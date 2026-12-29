import React from 'react';
import { zoneList } from '../data/zone';
import { useAppStore } from '../state/store';

/** Picks the zone behind every hour, weekday and day figure in the tool. */
export function ZoneSelect() {
  const zone = useAppStore((s) => s.zone);
  const setZone = useAppStore((s) => s.setZone);
  const zones = React.useMemo(() => zoneList(zone), [zone]);
  return (
    <label className="tj-zone">
      Time zone
      <select value={zone} onChange={(e) => setZone(e.target.value)}>
        {zones.map((z) => (
          <option key={z} value={z}>
            {z.replace(/_/g, ' ')}
          </option>
        ))}
      </select>
    </label>
  );
}
