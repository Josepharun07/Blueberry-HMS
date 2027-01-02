import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';
import {
  STATUS_LABEL,
  chairMarks,
  floorDesks,
  tableBoxSize,
  type FloorDesk,
  type FloorPayload,
  type FloorStatus,
  type FloorTable,
} from '../lib/pos-floor';

interface Editor {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  assigned: boolean;
  locked: boolean;
}

const EMPTY: FloorPayload = {
  canEdit: false,
  canAssignEditors: false,
  zones: ['Main room'],
  statusColours: { VACANT: '#3f9d4a', OCCUPIED: '#d4b106', FIRED: '#2b7fbf' },
  tables: [],
};

export function PosPage() {
  const navigate = useNavigate();
  const dragged = useRef(false);
  const [floor, setFloor] = useState<FloorPayload>(EMPTY);
  const [zone, setZone] = useState('Main room');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [editors, setEditors] = useState<Editor[]>([]);
  const [draft, setDraft] = useState({ label: '', seats: 4, zone: 'Main room' });
  const [colours, setColours] = useState(EMPTY.statusColours);
  const [zonesText, setZonesText] = useState('Main room, Patio, Terrace');

  const load = async () => {
    const response = await apiFetch('/api/v1/fnb/floor');
    if (!response.ok) {
      setError('The restaurant floor could not be loaded');
      setLoading(false);
      return;
    }
    const data = await response.json() as FloorPayload;
    setFloor(data);
    setColours(data.statusColours);
    setZonesText(data.zones.join(', '));
    setZone((current) => data.zones.includes(current) ? current : data.zones[0] ?? 'Main room');
    setDraft((current) => ({ ...current, zone: data.zones.includes(current.zone) ? current.zone : data.zones[0] ?? 'Main room' }));
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!editing || !floor.canAssignEditors) return;
    void apiFetch('/api/v1/fnb/floor/editors').then(async (response) => {
      if (response.ok) setEditors(await response.json() as Editor[]);
    });
  }, [editing, floor.canAssignEditors]);

  const desks = useMemo(
    () => floorDesks(floor.tables.filter((table) => table.zone === zone)),
    [floor.tables, zone],
  );

  const applyFloor = (data: FloorPayload) => {
    setFloor(data);
    setColours(data.statusColours);
    setZonesText(data.zones.join(', '));
  };

  const saveTable = async (table: Partial<FloorTable> & { label: string; seats: number; zone: string; posX: number; posY: number }) => {
    setError('');
    const response = await apiFetch('/api/v1/fnb/tables', {
      method: 'POST',
      body: JSON.stringify(table),
    });
    if (!response.ok) {
      setError('That table could not be saved');
      return;
    }
    applyFloor(await response.json() as FloorPayload);
  };

  const addTable = async () => {
    const nextNumber = floor.tables.length + 1;
    await saveTable({
      label: draft.label.trim() || `T${nextNumber}`,
      seats: draft.seats,
      zone: draft.zone,
      posX: 80 + (floor.tables.length % 4) * 190,
      posY: 80 + Math.floor(floor.tables.length / 4) * 170,
    });
    setDraft({ ...draft, label: '' });
  };

  const combine = async () => {
    setError('');
    const response = await apiFetch('/api/v1/fnb/tables/combine', {
      method: 'POST',
      body: JSON.stringify({ tableIds: selected }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({ message: 'Those tables could not be combined' }));
      setError(typeof body.message === 'string' ? body.message : 'Those tables could not be combined');
      return;
    }
    setSelected([]);
    applyFloor(await response.json() as FloorPayload);
  };

  const uncombine = async (tableId: string) => {
    setError('');
    const response = await apiFetch('/api/v1/fnb/tables/uncombine', {
      method: 'POST',
      body: JSON.stringify({ tableId }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({ message: 'Those tables could not be separated' }));
      setError(typeof body.message === 'string' ? body.message : 'Those tables could not be separated');
      return;
    }
    applyFloor(await response.json() as FloorPayload);
  };

  const saveSettings = async () => {
    setError('');
    const zones = zonesText.split(',').map((item) => item.trim()).filter(Boolean);
    const response = await apiFetch('/api/v1/fnb/floor/settings', {
      method: 'PUT',
      body: JSON.stringify({ zones, statusColours: colours }),
    });
    if (!response.ok) {
      setError('Floor settings could not be saved');
      return;
    }
    applyFloor(await response.json() as FloorPayload);
  };

  const assign = async (person: Editor, assigned: boolean) => {
    const response = await apiFetch(`/api/v1/fnb/floor/editors/${person.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ assigned }),
    });
    if (!response.ok) {
      setError('That table editor could not be updated');
      return;
    }
    setEditors(await response.json() as Editor[]);
  };

  const onDeskClick = (desk: FloorDesk) => {
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    if (editing) {
      const ids = desk.members.map((member) => member.id);
      setSelected((current) => {
        const allSelected = ids.every((id) => current.includes(id));
        return allSelected ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])];
      });
      return;
    }
    navigate(`/pos/${desk.primary.id}`);
  };

  const onDrag = (desk: FloorDesk, event: PointerEvent<HTMLButtonElement>) => {
    if (!editing) return;
    const startX = event.clientX;
    const startY = event.clientY;
    const origins = new Map(desk.members.map((member) => [member.id, { posX: member.posX, posY: member.posY }]));
    dragged.current = false;
    const move = (next: globalThis.PointerEvent) => {
      const dx = next.clientX - startX;
      const dy = next.clientY - startY;
      if (Math.hypot(dx, dy) > 4) dragged.current = true;
      setFloor((current) => ({
        ...current,
        tables: current.tables.map((item) => {
          const origin = origins.get(item.id);
          if (!origin) return item;
          return { ...item, posX: Math.max(16, origin.posX + dx), posY: Math.max(16, origin.posY + dy) };
        }),
      }));
    };
    const stop = (next: globalThis.PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      if (!dragged.current) return;
      const dx = next.clientX - startX;
      const dy = next.clientY - startY;
      void Promise.all(desk.members.map((member) => {
        const origin = origins.get(member.id) ?? { posX: member.posX, posY: member.posY };
        return saveTable({
          ...member,
          posX: Math.max(16, origin.posX + dx),
          posY: Math.max(16, origin.posY + dy),
        });
      }));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
  };

  if (loading) return <PageSkeleton variant="cards" label="Loading the restaurant floor" />;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-kicker">Restaurant</div>
          <h1 className="page-title">POS floor</h1>
        </div>
        {floor.canEdit && (
          <button
            type="button"
            className="pos-edit-icon"
            aria-label={editing ? 'Close floor editing' : 'Edit restaurant tables'}
            aria-pressed={editing}
            onClick={() => {
              setEditing((open) => !open);
              setSelected([]);
            }}
          >
            <Pencil size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {error && <div className="banner-error mb-4">{error}</div>}
      <div className="pos-floor-shell">
        <div className="pos-floor-toolbar">
          <div className="pos-zone-tabs" role="tablist" aria-label="Restaurant rooms">
            {floor.zones.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={item === zone}
                className={item === zone ? 'pos-zone-tab is-active' : 'pos-zone-tab'}
                onClick={() => setZone(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <div className="pos-legend">
            {(Object.keys(STATUS_LABEL) as FloorStatus[]).map((status) => (
              <span key={status}>
                <i style={{ background: floor.statusColours[status] }} />
                {STATUS_LABEL[status]}
              </span>
            ))}
          </div>
        </div>
        <div className="pos-floor-canvas" aria-label={`${zone} tables`}>
          {desks.map((desk) => {
            const size = tableBoxSize(desk.seats);
            const chairs = chairMarks(desk.seats);
            const selectedDesk = desk.members.every((member) => selected.includes(member.id));
            const colour = floor.statusColours[desk.status];
            return (
              <button
                key={desk.key}
                type="button"
                className={`pos-desk ${selectedDesk ? 'is-selected' : ''} ${desk.members.length > 1 ? 'is-combined' : ''}`}
                style={{
                  left: desk.posX,
                  top: desk.posY,
                  width: size.width + 44,
                  height: size.height + 44,
                  ['--status' as string]: colour,
                }}
                onClick={() => onDeskClick(desk)}
                onPointerDown={(event) => onDrag(desk, event)}
              >
                {chairs.map((chair, index) => (
                  <span
                    key={`${desk.key}-seat-${index}`}
                    className={`pos-chair side-${chair.side}`}
                    style={chair.side === 'top' || chair.side === 'bottom'
                      ? { left: `${18 + chair.along * (size.width + 8)}px` }
                      : { top: `${18 + chair.along * (size.height + 8)}px` }}
                  />
                ))}
                <span className="pos-desk-top" style={{ width: size.width, height: size.height }}>
                  <span className="pos-desk-stripe" />
                  <strong>{desk.label}</strong>
                  <em>{desk.seatParts.join(' + ')} seats</em>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {editing && floor.canEdit && (
        <div className="card mt-6 space-y-4">
          <h2 className="text-lg">Floor settings</h2>
          <div className="grid gap-3 md:grid-cols-4">
            <label className="pos-field">
              <span>Table number</span>
              <input className="input" value={draft.label} onChange={(event) => setDraft({ ...draft, label: event.target.value })} placeholder="T8" />
            </label>
            <label className="pos-field">
              <span>Seats</span>
              <input className="input" type="number" min={1} max={20} value={draft.seats} onChange={(event) => setDraft({ ...draft, seats: Number(event.target.value) })} />
            </label>
            <label className="pos-field">
              <span>Room</span>
              <select className="input" value={draft.zone} onChange={(event) => setDraft({ ...draft, zone: event.target.value })}>
                {floor.zones.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <button className="btn btn-primary self-end" type="button" onClick={() => void addTable()}>Add table</button>
          </div>
          {selected.length > 0 && (
            <div className="grid gap-3 md:grid-cols-3">
              {floor.tables.filter((table) => selected.includes(table.id)).map((table) => (
                <div key={table.id} className="rounded border border-[color:var(--line)] p-3">
                  <div className="font-medium">{table.label}</div>
                  <label className="pos-field">
                    <span>Seats</span>
                    <input
                      className="input"
                      type="number"
                      min={1}
                      max={20}
                      defaultValue={table.seats}
                      onBlur={(event) => void saveTable({ ...table, seats: Number(event.target.value) })}
                    />
                  </label>
                  {table.combinedGroupId && (
                    <button className="btn mt-2" type="button" onClick={() => void uncombine(table.id)}>Separate combined tables</button>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button className="btn" type="button" disabled={selected.length < 2} onClick={() => void combine()}>Combine selected tables</button>
            <p className="text-sm text-[color:var(--ink-soft)] self-center">Seat counts stay fixed. Combined tables share one check.</p>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {(Object.keys(STATUS_LABEL) as FloorStatus[]).map((status) => (
              <label key={status} className="pos-field">
                <span>{STATUS_LABEL[status]} colour</span>
                <input className="input" type="color" value={colours[status]} onChange={(event) => setColours({ ...colours, [status]: event.target.value })} />
              </label>
            ))}
          </div>
          <label className="pos-field">
            <span>Rooms</span>
            <input className="input" value={zonesText} onChange={(event) => setZonesText(event.target.value)} />
          </label>
          <button className="btn btn-primary" type="button" onClick={() => void saveSettings()}>Save colours and rooms</button>
          {floor.canAssignEditors && (
            <div>
              <h3 className="text-base mb-2">People who can edit tables</h3>
              <p className="text-sm text-[color:var(--ink-soft)] mb-3">Super admin and owner can already edit. Assign anyone else who should change the floor.</p>
              <ul className="space-y-2">
                {editors.map((person) => (
                  <li key={person.id} className="flex items-center justify-between gap-3 text-sm">
                    <span>{person.firstName} {person.lastName} · {person.role.replaceAll('_', ' ')}</span>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={person.locked || person.assigned}
                        disabled={person.locked}
                        onChange={(event) => void assign(person, event.target.checked)}
                      />
                      <span>Can edit tables</span>
                    </label>
                  </li>
                ))}
              </ul>
              <p className="text-sm mt-3"><Link className="underline" to="/staff">Staff</Link> can also assign this access.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
