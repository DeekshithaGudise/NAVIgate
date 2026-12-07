import { Search, SlidersHorizontal } from 'lucide-react';
import { AccessibilityControls } from '../navigation/AccessibilityControls';
export function SearchPanel() {
  return <section className="search-panel">
    <div className="eyebrow">UNIVERSAL WAYFINDING</div><h1>Where would you like to go?</h1>
    <p className="muted">Search destinations across buildings, floors and outdoor spaces.</p>
    <div className="search-input"><Search size={19}/><input placeholder="Search a place, room or amenity…" aria-label="Search destinations"/><button aria-label="Search filters"><SlidersHorizontal size={17}/></button></div>
    <div className="quick-filters"><button>All places</button><button>Departments</button><button>Amenities</button><button>Accessible</button></div>
    <div className="panel-divider"/><div className="panel-heading">ROUTE PREFERENCES</div><AccessibilityControls/>
  </section>;
}
