
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import sanitizeHtml from 'sanitize-html';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createWorker } from 'tesseract.js';
import { prisma } from '../models/prisma.js';

const root = path.resolve(process.cwd(), 'uploads');
const originalDir = path.join(root, 'original');
const processedDir = path.join(root, 'processed');

const allowed = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.svg',
  '.dxf',
  '.geojson'
]);

export interface ProcessedBlueprint {
  id: string;
  originalFileName: string;
  format: string;
  originalPath: string;
  processedPath: string;
  metadata: {
    width: number;
    height: number;
    pages?: number;
    units?: string;
    coordinateSystem: string;
    scaleKnown: boolean;
    orientationDegrees: number;
    sourceBytes: number;
    scaleMetersPerPixel?: number;
  };
  extractedText: string[];
  detectedElements: Array<{
    id: string;
    type: string;
    label: string;
    confidence: number;
    source: 'OCR' | 'VECTOR' | 'HEURISTIC';
    reviewRequired: boolean;
  }>;
  geometry: {
    type: 'FeatureCollection';
    features: unknown[];
  };
  processing: {
    status: 'READY_FOR_REVIEW' | 'MANUAL_SETUP_REQUIRED';
    warnings: string[];
    processedAt: string;
  };
}

function extension(name: string) {
  return path.extname(name).toLowerCase();
}

function safeName(name: string) {
  return path.basename(name)
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120) || 'blueprint';
}

function validateSignature(buffer: Buffer, ext: string) {
  if (
    ext === '.pdf' &&
    !buffer.subarray(0, 5).toString('ascii').startsWith('%PDF-')
  ) {
    throw new Error('The file extension is PDF but its content is not a PDF document.');
  }

  if (
    ext === '.png' &&
    buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a'
  ) {
    throw new Error('The PNG signature is invalid.');
  }

  if (
    (ext === '.jpg' || ext === '.jpeg') &&
    !(buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)
  ) {
    throw new Error('The JPEG signature is invalid.');
  }

  if (
    ext === '.svg' &&
    !/<svg\b/i.test(buffer.toString('utf8').slice(0, 20000))
  ) {
    throw new Error('The file does not contain an SVG root element.');
  }

  if (
    ext === '.dxf' &&
    !/\bSECTION\b|\bENTITIES\b/i.test(buffer.toString('utf8').slice(0, 10000))
  ) {
    throw new Error('The DXF structure could not be recognized.');
  }
}

function emptyGeometry() {
  return {
    type: 'FeatureCollection' as const,
    features: [] as unknown[]
  };
}

function textDetections(lines: string[]) {
  return lines.filter(Boolean).slice(0, 200).map((label) => ({
    id: randomUUID(),
    type: /entrance|exit|door/i.test(label)
      ? 'ACCESS_POINT'
      : /stair|lift|elevator/i.test(label)
        ? 'VERTICAL_CONNECTOR'
        : /corridor|passage/i.test(label)
          ? 'CORRIDOR'
          : 'ROOM_LABEL',
    label: label.trim().slice(0, 120),
    confidence: 0.45,
    source: 'OCR' as const,
    reviewRequired: true
  }));
}

async function extractPdf(buffer: Buffer) {
  const doc = await getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true
  }).promise;

  const lines: string[] = [];
  let width = 0;
  let height = 0;

  for (let n = 1; n <= Math.min(doc.numPages, 50); n++) {
    const page = await doc.getPage(n);
    const view = page.getViewport({ scale: 1 });

    if (n === 1) {
      width = view.width;
      height = view.height;
    }

    const content = await page.getTextContent();

    for (const item of content.items) {
      if ('str' in item && item.str.trim()) {
        lines.push(item.str.trim());
      }
    }
  }

  return {
    width,
    height,
    pages: doc.numPages,
    lines
  };
}

async function extractImage(buffer: Buffer) {
  const meta = await sharp(buffer, {
    limitInputPixels: 100_000_000
  }).metadata();

  let lines: string[] = [];

  try {
    const worker = await createWorker('eng');
    const result = await worker.recognize(buffer);

    lines = (result.data.text ?? '')
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean);

    await worker.terminate();
  } catch (error) {
    console.warn('OCR unavailable for this image:', error);
  }

  return {
    width: meta.width ?? 0,
    height: meta.height ?? 0,
    lines
  };
}

function parseGeoJson(buffer: Buffer) {
  const parsed = JSON.parse(buffer.toString('utf8'));

  if (
    !parsed ||
    ![
      'FeatureCollection',
      'Feature',
      'Point',
      'MultiPoint',
      'LineString',
      'MultiLineString',
      'Polygon',
      'MultiPolygon',
      'GeometryCollection'
    ].includes(parsed.type)
  ) {
    throw new Error('The GeoJSON document does not contain a supported GeoJSON object.');
  }

  const fc = parsed.type === 'FeatureCollection'
    ? parsed
    : parsed.type === 'Feature'
      ? { type: 'FeatureCollection', features: [parsed] }
      : {
          type: 'FeatureCollection',
          features: [{
            type: 'Feature',
            properties: {},
            geometry: parsed
          }]
        };

  const coords: number[][] = [];

  const walk = (v: unknown): void => {
    if (Array.isArray(v)) {
      if (
        v.length >= 2 &&
        typeof v[0] === 'number' &&
        typeof v[1] === 'number'
      ) {
        coords.push([v[0], v[1]]);
      } else {
        v.forEach(walk);
      }
    }
  };

  walk(fc.features);

  const xs = coords.map(c => c[0]);
  const ys = coords.map(c => c[1]);

  return {
    geometry: fc,
    width: xs.length ? Math.max(...xs) - Math.min(...xs) : 0,
    height: ys.length ? Math.max(...ys) - Math.min(...ys) : 0,
    lines: [] as string[]
  };
}

function parseDxf(buffer: Buffer) {
  const rows = buffer.toString('utf8')
    .replace(/\r/g, '')
    .split('\n');

  const pairs: Array<[number, string]> = [];

  for (let i = 0; i + 1 < rows.length; i += 2) {
    const code = Number(rows[i].trim());

    if (Number.isFinite(code)) {
      pairs.push([code, rows[i + 1].trim()]);
    }
  }

  let inEntities = false;

  let current:
    | { type: string; values: Array<[number, string]> }
    | undefined;

  const entities: Array<{
    type: string;
    values: Array<[number, string]>;
  }> = [];

  for (const [code, value] of pairs) {
    if (code === 0 && value === 'SECTION') {
      current = undefined;
      continue;
    }

    if (code === 2 && value === 'ENTITIES') {
      inEntities = true;
      continue;
    }

    if (code === 0 && value === 'ENDSEC') {
      if (current) entities.push(current);
      current = undefined;
      inEntities = false;
      continue;
    }

    if (!inEntities) continue;

    if (code === 0) {
      if (current) entities.push(current);

      current = {
        type: value,
        values: []
      };
    } else if (current) {
      current.values.push([code, value]);
    }
  }

  if (current) entities.push(current);

  const features: unknown[] = [];
  const points: number[][] = [];
  const lines: string[] = [];

  const detections: Array<{
    id: string;
    type: string;
    label: string;
    confidence: number;
    source: 'VECTOR';
    reviewRequired: boolean;
  }> = [];

  const get = (
    e: typeof entities[number],
    code: number
  ) => e.values.filter(v => v[0] === code).map(v => v[1]);

  const num = (
    e: typeof entities[number],
    code: number
  ) => Number(get(e, code)[0]);

  const addFeature = (
    type: string,
    coords: number[][],
    layer: string,
    closed = false
  ) => {
    coords.forEach(p => points.push(p));

    let geometry: any;

    if (
      type === 'LINE' ||
      type === 'LWPOLYLINE' ||
      type === 'POLYLINE'
    ) {
      geometry = closed && coords.length >= 3
        ? {
            type: 'Polygon',
            coordinates: [[...coords, coords[0]]]
          }
        : {
            type: 'LineString',
            coordinates: coords
          };
    } else {
      return;
    }

    features.push({
      type: 'Feature',
      properties: {
        source: 'DXF',
        entityType: type,
        layer,
        candidate: closed
          ? 'ROOM_BOUNDARY_CANDIDATE'
          : 'WALL_CANDIDATE',
        reviewRequired: true
      },
      geometry
    });

    detections.push({
      id: randomUUID(),
      type: closed
        ? 'ROOM_BOUNDARY_CANDIDATE'
        : 'WALL_CANDIDATE',
      label: layer || type + ' candidate',
      confidence: 0.25,
      source: 'VECTOR',
      reviewRequired: true
    });
  };

  for (const e of entities) {
    const layer = get(e, 8)[0] ?? '';

    if (e.type === 'LINE') {
      const a = [num(e, 10), num(e, 20)];
      const b = [num(e, 11), num(e, 21)];

      if (a.every(Number.isFinite) && b.every(Number.isFinite)) {
        addFeature('LINE', [a, b], layer);
      }
    } else if (e.type === 'LWPOLYLINE') {
      const xs = get(e, 10).map(Number);
      const ys = get(e, 20).map(Number);

      const coords = xs.map((x, i) => [x, ys[i]])
        .filter(p => p.length === 2 && p.every(Number.isFinite));

      if (coords.length > 1) {
        addFeature(
          'LWPOLYLINE',
          coords,
          layer,
          (Number(get(e, 70)[0] ?? 0) & 1) === 1
        );
      }
    } else if (e.type === 'TEXT' || e.type === 'MTEXT') {
      const text = get(e, 1)
        .concat(get(e, 3))
        .join(' ')
        .replace(/\\P/g, ' ')
        .trim();

      if (text) {
        lines.push(text);

        detections.push({
          id: randomUUID(),
          type: /entrance|exit|door/i.test(text)
            ? 'ACCESS_POINT'
            : /stair|lift|elevator/i.test(text)
              ? 'VERTICAL_CONNECTOR'
              : 'ROOM_LABEL',
          label: text.slice(0, 120),
          confidence: 0.6,
          source: 'VECTOR',
          reviewRequired: true
        });
      }
    }
  }

  const xs = points.map(p => p[0]);
  const ys = points.map(p => p[1]);

  return {
    geometry: {
      type: 'FeatureCollection' as const,
      features
    },
    width: xs.length ? Math.max(...xs) - Math.min(...xs) : 0,
    height: ys.length ? Math.max(...ys) - Math.min(...ys) : 0,
    lines,
    detections,
    entityCount: entities.length
  };
}

// --------------------------------------------------
// PROCESS BLUEPRINT
// Creates a database record immediately on upload.
// --------------------------------------------------

export async function processBlueprint(
  file: {
    path: string;
    originalname: string;
    size: number;
  }
): Promise<ProcessedBlueprint> {
  const ext = extension(file.originalname);

  if (!allowed.has(ext)) {
    throw new Error('Unsupported blueprint format.');
  }

  const id = randomUUID();

  await mkdir(originalDir, { recursive: true });
  await mkdir(processedDir, { recursive: true });

  const buffer = await readFile(file.path);

  validateSignature(buffer, ext);

  let width = 0;
  let height = 0;
  let pages: number | undefined;
  let lines: string[] = [];
  let geometry = emptyGeometry();
  let units: string | undefined;
  const warnings: string[] = [];
  let dxfDetections: any[] = [];

  if (ext === '.pdf') {
    const result = await extractPdf(buffer);

    ({ width, height, lines } = result);
    pages = result.pages;

    if (!lines.length) {
      warnings.push(
        'No selectable text was found in the PDF. Use manual review or OCR on a rendered page.'
      );
    }
  } else if (['.png', '.jpg', '.jpeg'].includes(ext)) {
    const result = await extractImage(buffer);

    ({ width, height, lines } = result);

    if (!lines.length) {
      warnings.push(
        'OCR did not return readable labels. Review the map manually.'
      );
    }
  } else if (ext === '.svg') {
    const svg = buffer.toString('utf8');

    const clean = sanitizeHtml(svg, {
      allowedTags: [
        'svg', 'g', 'path', 'rect', 'circle', 'ellipse',
        'line', 'polyline', 'polygon', 'text', 'tspan',
        'defs', 'clipPath', 'mask', 'linearGradient',
        'radialGradient', 'stop', 'title', 'desc'
      ],
      allowedAttributes: {
        '*': [
          'id', 'class', 'transform', 'x', 'y', 'x1', 'x2',
          'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry',
          'width', 'height', 'viewBox', 'd', 'points',
          'fill', 'stroke', 'stroke-width', 'opacity',
          'font-size', 'text-anchor', 'xmlns', 'offset',
          'stop-color', 'stop-opacity', 'clip-path', 'mask'
        ]
      },
      allowedSchemes: []
    });

    const vb = svg.match(/viewBox=["']\s*([\d. -]+)["']/i);
    const w = svg.match(/\bwidth=["']([\d.]+)/i);
    const h = svg.match(/\bheight=["']([\d.]+)/i);

    const dims = vb?.[1].trim().split(/[ ,]+/).map(Number);

    width = dims?.[2] ?? Number(w?.[1] ?? 0);
    height = dims?.[3] ?? Number(h?.[1] ?? 0);

    lines = [...clean.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi)]
      .map(m => m[1].replace(/<[^>]+>/g, ' ').trim())
      .filter(Boolean);

    await writeFile(
      path.join(processedDir, `${id}.sanitized.svg`),
      clean
    );
  } else if (ext === '.geojson') {
    const result = parseGeoJson(buffer);

    geometry = result.geometry;
    width = result.width;
    height = result.height;
    units = 'DEGREES';
  } else if (ext === '.dxf') {
    const result = parseDxf(buffer);

    geometry = result.geometry;
    width = result.width;
    height = result.height;
    units = 'DRAWING_UNITS';
    lines = result.lines;
    dxfDetections = result.detections;

    if (!result.entityCount) {
      warnings.push(
        'No CAD entities were detected. Check the DXF version or use a PDF/image export.'
      );
    } else {
      warnings.push(
        `DXF entities detected: ${result.entityCount}. CAD geometry extraction requires review before publishing.`
      );
    }
  }

  const detections = [
    ...textDetections(lines),
    ...dxfDetections
  ];

  if (!width || !height) {
    warnings.push(
      'Dimensions could not be inferred reliably. Define the map bounds during manual setup.'
    );
  }

  if (
    !detections.length &&
    ext !== '.geojson' &&
    ext !== '.dxf'
  ) {
    warnings.push(
      'No room labels were detected. Add rooms and circulation areas manually.'
    );
  }

  const result: ProcessedBlueprint = {
    id,
    originalFileName: safeName(file.originalname),
    format: ext.slice(1).toUpperCase(),
    originalPath: path.relative(root, file.path),
    processedPath: path.relative(
      root,
      path.join(processedDir, `${id}.json`)
    ),
    metadata: {
      width,
      height,
      pages,
      units,
      coordinateSystem: ext === '.geojson'
        ? 'WGS84 longitude/latitude'
        : 'SOURCE_LOCAL_UNCALIBRATED',
      scaleKnown: false,
      orientationDegrees: 0,
      sourceBytes: file.size
    },
    extractedText: lines.slice(0, 500),
    detectedElements: detections,
    geometry,
    processing: {
      status: (!width || !height || !detections.length)
        ? 'MANUAL_SETUP_REQUIRED'
        : 'READY_FOR_REVIEW',
      warnings,
      processedAt: new Date().toISOString()
    }
  };

  // Save the processed JSON.
  await writeFile(
    path.join(processedDir, `${id}.json`),
    JSON.stringify(result, null, 2)
  );

  // Create the database record immediately.
  // A blueprint does not need a location or floor to be saved.
  const sourceUrl = `/uploads/${result.originalPath.replace(/\\/g, '/')}`;

  await prisma.blueprint.create({
    data: {
      id: result.id,
      locationId: null,
      floorId: null,
      name: result.originalFileName,
      format: result.format,
      sourceUrl,
      coordinateSystem: {
        units: result.metadata.units ?? 'UNKNOWN',
        orientationDegrees: 0,
        scaleMetersPerPixel: null,
        sourceReference: result.metadata.coordinateSystem
      },
      metadata: JSON.parse(JSON.stringify(result)),
      status: 'DRAFT'
    }
  });

  return result;
}

// --------------------------------------------------
// PERSIST CALIBRATION
// Updates the existing database record.
// Prevents floor blueprint overwrites.
// --------------------------------------------------

export async function persistCalibration(
  id: string,
  calibration: Record<string, unknown>
) {
  const target = path.join(processedDir, `${id}.json`);

  const current = JSON.parse(
    await readFile(target, 'utf8')
  ) as ProcessedBlueprint & {
    calibration?: Record<string, unknown>;
    databaseBlueprintId?: string;
    studioDraft?: {
      reviewStatus: string;
    };
  };

  const previousCalibration = current.calibration;
  const blueprintId = current.databaseBlueprintId ?? current.id;

  const calibrationSignature = (
    value: Record<string, unknown> | undefined
  ) => JSON.stringify({
    locationId: value?.locationId,
    buildingId: value?.buildingId,
    floorId: value?.floorId,
    units: value?.units,
    metersPerPixel: value?.metersPerPixel,
    orientationDegrees: value?.orientationDegrees,
    manualSetup: value?.manualSetup,
    boundary: value?.buildingBoundaryConfirmed
  });

  const calibrationChanged =
    calibrationSignature(previousCalibration) !==
    calibrationSignature(calibration);

  current.calibration = calibration;

  const geographic =
    String(calibration.units ?? '').toUpperCase() === 'DEGREES';

  const drawingUnitsDeclared =
    current.format === 'DXF' &&
    ['METERS', 'FEET'].includes(
      String(calibration.units ?? '').toUpperCase()
    );

  const calibrated =
    geographic ||
    drawingUnitsDeclared ||
    (
      calibration.manualSetup !== true &&
      Number(calibration.metersPerPixel) > 0
    );

  if (current.format === 'GEOJSON' && !geographic) {
    throw new Error(
      'GeoJSON coordinates use longitude/latitude degrees. Select DEGREES for this source.'
    );
  }

  current.metadata.scaleKnown = calibrated;

  current.metadata.scaleMetersPerPixel =
    calibrated && !geographic && !drawingUnitsDeclared
      ? Number(calibration.metersPerPixel)
      : undefined;

  current.metadata.orientationDegrees =
    Number(calibration.orientationDegrees ?? 0);

  current.metadata.coordinateSystem =
    String(calibration.units ?? current.metadata.coordinateSystem);

  current.metadata.units =
    String(calibration.units ?? current.metadata.units ?? '');

  current.processing.status = 'READY_FOR_REVIEW';

  current.processing.warnings =
    current.processing.warnings.filter(
      w => !w.includes('manual setup')
    );

  current.processing.processedAt = new Date().toISOString();

  const locationId =
    typeof calibration.locationId === 'string' &&
    calibration.locationId
      ? calibration.locationId
      : null;

  const buildingId =
    typeof calibration.buildingId === 'string' &&
    calibration.buildingId
      ? calibration.buildingId
      : null;

  const floorId =
    typeof calibration.floorId === 'string' &&
    calibration.floorId
      ? calibration.floorId
      : null;

  // A floor cannot be assigned without a location.
  if (!locationId && (buildingId || floorId)) {
    throw new Error(
      'Select a location before assigning a building or floor.'
    );
  }

  if (locationId && buildingId) {
    const building = await prisma.building.findFirst({
      where: {
        id: buildingId,
        locationId
      }
    });

    if (!building) {
      throw new Error(
        'Selected building does not belong to the selected location.'
      );
    }
  }

  if (locationId && floorId) {
    const floor = await prisma.floor.findFirst({
      where: {
        id: floorId,
        locationId,
        ...(buildingId ? { buildingId } : {})
      }
    });

    if (!floor) {
      throw new Error(
        'Selected floor does not belong to the selected location and building.'
      );
    }

    // Prevent a different blueprint from being silently overwritten.
    const conflict = await prisma.blueprint.findFirst({
      where: {
        floorId,
        id: {
          not: blueprintId
        }
      }
    });

    if (conflict) {
      throw new Error(
        'Another blueprint is already assigned to this floor. Remove or reassign that blueprint before continuing.'
      );
    }
  }

  const data = {
    locationId,
    floorId,
    name: current.originalFileName,
    format: current.format,
    sourceUrl: `/uploads/${current.originalPath.replace(/\\/g, '/')}`,
    coordinateSystem: {
      units: calibration.units ?? 'UNKNOWN',
      orientationDegrees: current.metadata.orientationDegrees,
      scaleMetersPerPixel:
        current.metadata.scaleMetersPerPixel ?? null,
      sourceReference: current.metadata.coordinateSystem
    },
    metadata: JSON.parse(JSON.stringify(current)),
    status: locationId && calibrated
      ? 'READY' as const
      : 'DRAFT' as const
  };

  // Update the existing record by its stable ID.
  // This also supports older processed files without a DB record.
  const saved = await prisma.blueprint.upsert({
    where: {
      id: blueprintId
    },
    create: {
      id: blueprintId,
      ...data
    },
    update: data
  });

  // When calibration changes, invalidate previously reviewed/published
  // versions so they must go through review again.
  if (calibrationChanged) {
    await prisma.mapVersion.updateMany({
      where: {
        blueprintId: saved.id,
        status: 'PUBLISHED'
      },
      data: {
        status: 'ARCHIVED'
      }
    });

    await prisma.mapVersion.updateMany({
      where: {
        blueprintId: saved.id,
        status: 'REVIEWED'
      },
      data: {
        status: 'DRAFT'
      }
    });

    if (current.studioDraft) {
      current.studioDraft.reviewStatus = 'DRAFT';
    }
  }

  current.databaseBlueprintId = saved.id;

  // Keep the processed JSON synchronized with the database record.
  await writeFile(
    target,
    JSON.stringify(current, null, 2)
  );

  return current;
}

export {
  originalDir,
  processedDir,
  allowed,
  extension
};
