import {useEffect,useRef,useState} from 'react';
import {getDocument,GlobalWorkerOptions} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
GlobalWorkerOptions.workerSrc=workerUrl;
export function PdfPreview({src}:{src:string}){
 const canvas=useRef<HTMLCanvasElement>(null);const [error,setError]=useState('');
 useEffect(()=>{let cancelled=false;const task=getDocument({url:src});task.promise.then(async document=>{const page=await document.getPage(1);const viewport=page.getViewport({scale:1.25});const target=canvas.current;const context=target?.getContext('2d');if(!target||!context||cancelled)return;target.width=viewport.width;target.height=viewport.height;await page.render({canvasContext:context,viewport}).promise;}).catch(()=>{if(!cancelled)setError('PDF preview could not be rendered. The original file is still preserved.');});return()=>{cancelled=true;void task.destroy();};},[src]);
 return <div className="bp-pdf-canvas-wrap">{error?<span>{error}</span>:<canvas ref={canvas} aria-label="First page of uploaded PDF blueprint"/>}</div>;
}