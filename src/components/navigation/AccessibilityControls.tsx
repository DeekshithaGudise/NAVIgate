import { Accessibility, Footprints, MoveUpRight } from 'lucide-react';
import { useAppStore } from '../../store/appStore';
export function AccessibilityControls() {
  const profile = useAppStore((s) => s.accessibility);
  const update = useAppStore((s) => s.updateAccessibility);
  return <div className="accessibility-controls">
    <label><input type="checkbox" checked={profile.wheelchair} onChange={(e)=>update({wheelchair:e.target.checked, avoidStairs:e.target.checked})}/><Accessibility size={16}/> Wheelchair accessible</label>
    <label><input type="checkbox" checked={profile.avoidStairs} onChange={(e)=>update({avoidStairs:e.target.checked})}/><Footprints size={16}/> Avoid stairs</label>
    <label><input type="checkbox" checked={profile.preferRamps} onChange={(e)=>update({preferRamps:e.target.checked})}/><MoveUpRight size={16}/> Prefer ramps</label>
  </div>;
}
