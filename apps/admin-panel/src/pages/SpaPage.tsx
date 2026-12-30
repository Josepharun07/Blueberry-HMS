import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface SpaService {
  id: string;
  name: string;
  durationMinutes: number;
  pricePaise: number;
}

interface SpaResource {
  id: string;
  name: string;
}

interface StayPackage {
  id: string;
  name: string;
  pricePaise: number;
}

interface Stay {
  bookingId: string;
  roomNumber: string;
  guestName: string;
  guestLastName: string;
  packageIds: string[];
}

interface Appointment {
  id: string;
  guestName: string;
  serviceName: string;
  resourceName: string;
  startsAt: string;
  status: string;
  settlement: string | null;
}

function rupees(paise: number): string {
  return `₹${(paise / 100).toFixed(2)}`;
}

function localValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function SpaPage() {
  const [services, setServices] = useState<SpaService[]>([]);
  const [resources, setResources] = useState<SpaResource[]>([]);
  const [packages, setPackages] = useState<StayPackage[]>([]);
  const [stays, setStays] = useState<Stay[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [serviceId, setServiceId] = useState('');
  const [resourceId, setResourceId] = useState('');
  const [startsAt, setStartsAt] = useState(localValue(new Date(Date.now() + 60 * 60 * 1000)));
  const [roomNumber, setRoomNumber] = useState('101');
  const [guestLastName, setGuestLastName] = useState('');
  const [packageId, setPackageId] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const [catalogResponse, staysResponse, appointmentsResponse] = await Promise.all([
      apiFetch('/api/v1/wellness/catalog'),
      apiFetch('/api/v1/wellness/stays'),
      apiFetch('/api/v1/wellness/spa/appointments'),
    ]);
    if (!catalogResponse.ok || !staysResponse.ok || !appointmentsResponse.ok) {
      setError('The spa desk could not be loaded');
      setLoading(false);
      return;
    }
    const catalog = await catalogResponse.json() as {
      services: SpaService[];
      resources: SpaResource[];
      packages: StayPackage[];
    };
    setServices(catalog.services);
    setResources(catalog.resources);
    setPackages(catalog.packages);
    setServiceId((current) => current || catalog.services[0]?.id || '');
    setResourceId((current) => current || catalog.resources[0]?.id || '');
    setPackageId((current) => current || catalog.packages[0]?.id || '');
    setStays(await staysResponse.json() as Stay[]);
    setAppointments(await appointmentsResponse.json() as Appointment[]);
    setError('');
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const book = async () => {
    setError('');
    const response = await apiFetch('/api/v1/wellness/spa/appointments', {
      method: 'POST',
      body: JSON.stringify({
        serviceId,
        resourceId,
        startsAt: new Date(startsAt).toISOString(),
        roomNumber: roomNumber.trim(),
        guestLastName: guestLastName.trim(),
      }),
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({ message: 'The appointment could not be booked' }));
      setError(typeof body.message === 'string' ? body.message : 'The appointment could not be booked');
      return;
    }
    await load();
  };

  const complete = async (id: string) => {
    setError('');
    const response = await apiFetch(`/api/v1/wellness/spa/appointments/${id}/complete`, { method: 'POST' });
    if (!response.ok) {
      setError('That appointment could not be completed');
      return;
    }
    await load();
  };

  const attach = async () => {
    const stay = stays.find((item) => item.roomNumber === roomNumber.trim());
    if (!stay || !packageId) {
      setError('Choose an in-house room and a package');
      return;
    }
    setError('');
    const response = await apiFetch('/api/v1/wellness/packages/attach', {
      method: 'POST',
      body: JSON.stringify({ bookingId: stay.bookingId, packageId }),
    });
    if (!response.ok) {
      setError('The package could not be attached');
      return;
    }
    await load();
  };

  if (loading) return <PageSkeleton variant="list" label="Loading the spa desk" />;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-kicker">Wellness</div>
          <h1 className="page-title">Spa desk</h1>
        </div>
      </div>
      {error && <div className="banner-error mb-4">{error}</div>}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card space-y-3">
          <h2 className="text-lg">Book a treatment</h2>
          <label className="label" htmlFor="spa-service">Treatment</label>
          <select id="spa-service" className="input" value={serviceId} onChange={(event) => setServiceId(event.target.value)}>
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name} · {service.durationMinutes} min · {rupees(service.pricePaise)}
              </option>
            ))}
          </select>
          <label className="label" htmlFor="spa-room">Spa room</label>
          <select id="spa-room" className="input" value={resourceId} onChange={(event) => setResourceId(event.target.value)}>
            {resources.map((resource) => (
              <option key={resource.id} value={resource.id}>{resource.name}</option>
            ))}
          </select>
          <label className="label" htmlFor="spa-start">Start</label>
          <input id="spa-start" className="input" type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
          <label className="label" htmlFor="spa-guest-room">In-house room</label>
          <input id="spa-guest-room" className="input" value={roomNumber} onChange={(event) => setRoomNumber(event.target.value)} />
          <label className="label" htmlFor="spa-last-name">Guest last name</label>
          <input id="spa-last-name" className="input" value={guestLastName} onChange={(event) => setGuestLastName(event.target.value)} />
          <button className="btn btn-primary" onClick={() => void book()}>Book treatment</button>
        </div>
        <div className="card space-y-3">
          <h2 className="text-lg">Stay package</h2>
          <p className="text-sm text-gray-600">Attach a package to the in-house room above. Included treatments post nothing extra when they are completed.</p>
          <select className="input" value={packageId} onChange={(event) => setPackageId(event.target.value)}>
            {packages.map((item) => (
              <option key={item.id} value={item.id}>{item.name} · {rupees(item.pricePaise)}</option>
            ))}
          </select>
          <button className="btn btn-primary" onClick={() => void attach()}>Attach package</button>
          <ul className="text-sm space-y-1">
            {stays.map((stay) => (
              <li key={stay.bookingId}>Room {stay.roomNumber} · {stay.guestName}{stay.packageIds.length ? ' · package attached' : ''}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="card mt-6">
        <h2 className="text-lg mb-3">Appointments</h2>
        {appointments.length === 0 && <p className="text-sm text-gray-600">No spa appointments yet.</p>}
        <ul className="space-y-3">
          {appointments.map((appointment) => (
            <li key={appointment.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-[color:var(--line)] pb-3">
              <div>
                <div className="font-medium">{appointment.serviceName} · {appointment.guestName}</div>
                <div className="text-sm text-gray-600">
                  {appointment.resourceName} · {new Date(appointment.startsAt).toLocaleString()} · {appointment.status}
                  {appointment.settlement ? ` · ${appointment.settlement}` : ''}
                </div>
              </div>
              {appointment.status === 'BOOKED' && (
                <button className="btn btn-primary" onClick={() => void complete(appointment.id)}>Complete</button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
