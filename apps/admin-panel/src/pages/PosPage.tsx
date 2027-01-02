import { useEffect, useMemo, useState, type PointerEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Pencil } from 'lucide-react';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';
import {
  STATUS_LABEL,
  chairMarks,
  tableBoxSize,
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

  const visible = useMemo(
    () => floor.tables.filter((table) => table.zone === zone),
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
      posX: 80 + (floor.tables.length % 4) * 170,
      posY: 80 + Math.floor(floor.tables.length / 4) * 150,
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

  const onTableClick = (table: FloorTable) => {
    if (editing) {
      setSelected((current) => current.includes(table.id) ? current.filter((id) => id !== table.id) : [...current, table.id]);
      return;
    }
    navigate(`/pos/${table.id}`);
  };

  const onDrag = (table: FloorTable, event: PointerEvent<HTMLButtonElement>) => {
    if (!editing) return;
    const startX = event.clientX;
    const startY = event.clientY;
    const originX = table.posX;
    const originY = table.posY;
    const move = (next: PointerEvent) => {
      const posX = Math.max(16, originX + next.clientX - startX);
      const posY = Math.max(16, originY + next.clientY - startY);
      setFloor((current) => ({
        ...current,
        tables: current.tables.map((item) => item.id === table.id ? { ...item, posX, posY } : item),
      }));
    };
    const stop = (next: PointerEvent) => {
      window.removeEventListener('pointermove', move as unknown as EventListener);
      window.removeEventListener('pointerup', stop as unknown as EventListener);
      const posX = Math.max(16, originX + next.clientX - startX);
      const posY = Math.max(16, originY + next.clientY - startY);
      void saveTable({ ...table, posX, posY });
    };
    window.addEventListener('pointermove', move as unknown as EventListener);
    window.addEventListener('pointerup', stop as unknown as EventListener);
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
          {visible.map((table) => {
            const size = tableBoxSize(table.seats);
            const chairs = chairMarks(table.seats, size.width, size.height);
            const combined = table.combinedLabels.length > 1;
            return (
              <button
                key={table.id}
                type="button"
                className={`pos-table ${selected.includes(table.id) ? 'is-selected' : ''} ${combined ? 'is-combined' : ''}`}
                style={{
                  left: table.posX,
                  top: table.posY,
                  width: size.width,
                  height: size.height,
                  background: floor.statusColours[table.status],
                }}
                onClick={() => onTableClick(table)}
                onPointerDown={(event) => onDrag(table, event)}
              >
                {chairs.map((chair, index) => (
                  <span key={`${table.id}-seat-${index}`} className="pos-chair" style={{ left: chair.x, top: chair.y }} />
                ))}
                <strong>{combined ? table.combinedLabels.join('+') : table.label}</strong>
                <em>{table.seats} seats</em>
              </button>
            );
          })}
        </div>
      </div>

      {editing && floor.canEdit && (
        <div className="card mt-6 space-y-4">
          <h2 className="text-lg">Floor settings</h2>
          <div className="grid gap-3 md:grid-cols-4">
            <label className="text-sm">Table number
              <input className="input mt-1" value={draft.label} onChange={(event) => setDraft({ ...draft, label: event.target.value })} placeholder="T8" />
            </label>
            <label className="text-sm">Seats
              <input className="input mt-1" type="number" min={1} max={20} value={draft.seats} onChange={(event) => setDraft({ ...draft, seats: Number(event.target.value) })} />
            </label>
            <label className="text-sm">Room
              <select className="input mt-1" value={draft.zone} onChange={(event) => setDraft({ ...draft, zone: event.target.value })}>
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
                  <label className="text-sm">Seats
                    <input
                      className="input mt-1"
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
              <label key={status} className="text-sm">{STATUS_LABEL[status]} colour
                <input className="input mt-1" type="color" value={colours[status]} onChange={(event) => setColours({ ...colours, [status]: event.target.value })} />
              </label>
            ))}
          </div>
          <label className="text-sm">Rooms
            <input className="input mt-1" value={zonesText} onChange={(event) => setZonesText(event.target.value)} />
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
                      Can edit tables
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
