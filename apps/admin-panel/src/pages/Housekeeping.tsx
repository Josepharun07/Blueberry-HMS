import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface Room {
  id: string;
  roomNumber: string;
  type: string;
  status: string;
}

const NEXT_STATUS = ['AVAILABLE', 'CLEANING', 'MAINTENANCE', 'OUT_OF_ORDER'];

export function Housekeeping() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const response = await apiFetch('/api/v1/rooms');
    if (!response.ok) {
      setError('Rooms could not be loaded');
      setLoading(false);
      return;
    }
    setRooms((await response.json()) as Room[]);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const changeStatus = async (room: Room, status: string) => {
    setError('');
    const response = await apiFetch(`/api/v1/rooms/${room.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (!response.ok) {
      setError('That status change was refused');
      return;
    }
    await load();
  };

  const groups = NEXT_STATUS.concat('OCCUPIED').map((status) => ({
    status,
    rooms: rooms.filter((room) => room.status === status),
  }));

  if (loading) return <PageSkeleton variant="list" label="Loading housekeeping" />;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-kicker">Rooms</div>
          <h1 className="page-title">Housekeeping</h1>
          <p className="page-lead">Occupied rooms are released only by checkout.</p>
        </div>
      </div>
      {error && <div className="banner-error mb-4">{error}</div>}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {groups.map((group) => (
          <section key={group.status} className="card">
            <h2 className="mb-4 border-b border-[color:var(--line)] pb-3 text-lg">{group.status} ({group.rooms.length})</h2>
            {group.rooms.length === 0 && <p className="text-sm text-gray-500">None</p>}
            <ul className="space-y-3">
              {group.rooms.map((room) => (
                <li key={room.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
                  <span>Room {room.roomNumber} · {room.type}</span>
                  {room.status === 'OCCUPIED' ? (
                    <span className="text-gray-500">Checkout releases this room</span>
                  ) : (
                    <select
                      className="input sm:w-48"
                      value={room.status}
                      onChange={(event) => void changeStatus(room, event.target.value)}
                    >
                      {NEXT_STATUS.map((status) => (
                        <option key={status} value={status}>{status}</option>
                      ))}
                    </select>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
