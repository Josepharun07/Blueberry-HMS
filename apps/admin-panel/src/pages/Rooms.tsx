import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api/http';
import { RoomStatusModal } from '../components/rooms/RoomStatusModal';
import { RoomDetailsModal } from '../components/rooms/RoomDetailsModal';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface Room {
  id: string;
  roomNumber: string;
  floor: number;
  type: string;
  status: string;
  basePrice: string;
  maxOccupancy: number;
  description: string;
  amenities: string[];
  viewType: string;
  isActive: boolean;
}

const STATUS_FILTERS = [
  { value: 'ALL', label: 'All Rooms', color: 'bg-gray-100 text-gray-800' },
  { value: 'AVAILABLE', label: 'Available', color: 'bg-green-100 text-green-800' },
  { value: 'OCCUPIED', label: 'Occupied', color: 'bg-red-100 text-red-800' },
  { value: 'CLEANING', label: 'Cleaning', color: 'bg-yellow-100 text-yellow-800' },
  { value: 'MAINTENANCE', label: 'Maintenance', color: 'bg-orange-100 text-orange-800' },
];

export function Rooms() {
  const queryClient = useQueryClient();
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('ALL');

  const { data: rooms, isLoading } = useQuery({
    queryKey: ['rooms'],
    queryFn: async () => {
      const response = await apiFetch('/api/v1/rooms');
      if (!response.ok) throw new Error('Failed to fetch rooms');
      return response.json() as Promise<Room[]>;
    },
  });

  const filteredRooms = useMemo(() => {
    if (!rooms) return [];
    if (statusFilter === 'ALL') return rooms;
    return rooms.filter(room => room.status === statusFilter);
  }, [rooms, statusFilter]);

  const statusCounts = useMemo(() => {
    if (!rooms) return {};
    return rooms.reduce((acc, room) => {
      acc[room.status] = (acc[room.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
  }, [rooms]);

  const handleChangeStatus = (room: Room) => {
    setSelectedRoom(room);
    setIsStatusModalOpen(true);
  };

  const handleViewDetails = (room: Room) => {
    setSelectedRoom(room);
    setIsDetailsModalOpen(true);
  };

  const handleStatusChanged = () => {
    queryClient.invalidateQueries({ queryKey: ['rooms'] });
  };

  const getStatusColor = (status: string) => {
    const colors = {
      AVAILABLE: 'bg-green-100 text-green-800',
      OCCUPIED: 'bg-red-100 text-red-800',
      CLEANING: 'bg-yellow-100 text-yellow-800',
      MAINTENANCE: 'bg-orange-100 text-orange-800',
      OUT_OF_ORDER: 'bg-gray-100 text-gray-800',
    };
    return colors[status as keyof typeof colors] || 'bg-gray-100 text-gray-800';
  };

  if (isLoading) {
    return <PageSkeleton variant="cards" label="Loading rooms" />;
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-kicker">Stays</div>
          <h1 className="page-title">Rooms</h1>
        </div>
        <button className="btn btn-primary">+ Add Room</button>
      </div>

      <div className="tab-list mb-6">
        {STATUS_FILTERS.map((filter) => {
          const count = filter.value === 'ALL' 
            ? rooms?.length 
            : statusCounts[filter.value] || 0;
          
          return (
            <button
              key={filter.value}
              onClick={() => setStatusFilter(filter.value)}
              aria-pressed={statusFilter === filter.value}
              className={`tab ${statusFilter === filter.value ? 'tab-active' : ''}`}
            >
              {filter.label}
              <span className="ml-2 rounded bg-[color:var(--muted)] px-1.5 py-0.5 text-xs text-[color:var(--ink-soft)]">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {filteredRooms.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          No rooms found with status: {statusFilter}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {filteredRooms.map((room) => (
            <div
              key={room.id}
              className="card flex flex-col transition-colors hover:border-[color:var(--line-strong)]"
            >
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg">
                    Room {room.roomNumber}
                  </h3>
                  <p className="text-sm text-gray-500">Floor {room.floor}</p>
                </div>
                <span
                  className={`status-chip ${getStatusColor(
                    room.status
                  )}`}
                >
                  {room.status}
                </span>
              </div>

              <div className="space-y-1 text-sm text-gray-600">
                <p>Type: {room.type}</p>
                <p>Capacity: {room.maxOccupancy} guests</p>
                <p className="font-semibold text-gray-900">₹{room.basePrice}/night</p>
              </div>

              <div className="mt-auto flex gap-2 pt-4">
                <button
                  onClick={() => handleViewDetails(room)}
                  className="btn flex-1 !px-2 !text-xs"
                >
                  View Details
                </button>
                <button
                  onClick={() => handleChangeStatus(room)}
                  className="btn btn-primary flex-1 !px-2 !text-xs"
                >
                  Change Status
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <RoomStatusModal
        room={selectedRoom}
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        onStatusChanged={handleStatusChanged}
      />

      <RoomDetailsModal
        room={selectedRoom}
        isOpen={isDetailsModalOpen}
        onClose={() => setIsDetailsModalOpen(false)}
      />
    </div>
  );
}
