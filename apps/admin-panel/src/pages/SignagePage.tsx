import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

type ContentKind = 'VIDEO' | 'IMAGE' | 'SLIDESHOW' | 'MUSIC' | 'WEBSITE' | 'TEXT';
type Fit = 'FIT' | 'FILL' | 'STRETCH';
type DisplayKind = 'KITCHEN' | 'FRONT_DESK';

interface SignageContent {
  id: string;
  name: string;
  kind: ContentKind;
  payload: Record<string, unknown>;
  fit: Fit;
  scalePercent: number;
}

interface SignageDisplay {
  id: string;
  name: string;
  slug: string;
  username: string;
  kind: DisplayKind;
  contentId: string | null;
  url: string;
}

interface SignageDevice {
  sessionId: string;
  displayId: string;
  deviceId: string;
  lastSeenAt: string;
  connected: boolean;
}

interface Desk {
  contents: SignageContent[];
  displays: SignageDisplay[];
  devices: SignageDevice[];
}

const KINDS: ContentKind[] = ['VIDEO', 'IMAGE', 'SLIDESHOW', 'MUSIC', 'WEBSITE', 'TEXT'];
const FITS: Fit[] = ['FIT', 'FILL', 'STRETCH'];

function payloadFrom(kind: ContentKind, form: { url: string; text: string; images: string; intervalSeconds: string }) {
  if (kind === 'TEXT') return { text: form.text, background: '#0e3358', color: '#ffffff' };
  if (kind === 'SLIDESHOW') {
    return {
      images: form.images.split('\n').map((line) => line.trim()).filter(Boolean),
      intervalSeconds: Number(form.intervalSeconds) || 8,
    };
  }
  return { url: form.url };
}

export function SignagePage() {
  const [desk, setDesk] = useState<Desk | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [contentForm, setContentForm] = useState({
    name: '',
    kind: 'TEXT' as ContentKind,
    url: '',
    text: '',
    images: '',
    intervalSeconds: '8',
    fit: 'FIT' as Fit,
    scalePercent: '100',
  });
  const [displayForm, setDisplayForm] = useState({
    name: 'Kitchen display',
    slug: 'kitchen',
    username: 'kitchen-display',
    password: '',
    kind: 'KITCHEN' as DisplayKind,
    contentId: '',
  });

  const load = async () => {
    const response = await apiFetch('/api/v1/signage');
    if (!response.ok) {
      setError('Signage could not be loaded');
      return;
    }
    setDesk(await response.json() as Desk);
  };

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { void load(); }, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const saveContent = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const response = await apiFetch('/api/v1/signage/contents', {
      method: 'POST',
      body: JSON.stringify({
        name: contentForm.name,
        kind: contentForm.kind,
        payload: payloadFrom(contentForm.kind, contentForm),
        fit: contentForm.fit,
        scalePercent: Number(contentForm.scalePercent),
      }),
    });
    if (!response.ok) {
      setError('That content could not be saved. Use an https address, or a text message.');
      return;
    }
    setNotice('Content saved.');
    setContentForm((current) => ({ ...current, name: '', url: '', text: '', images: '' }));
    await load();
  };

  const saveDisplay = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    const response = await apiFetch('/api/v1/signage/displays', {
      method: 'POST',
      body: JSON.stringify({
        ...displayForm,
        contentId: displayForm.contentId || null,
      }),
    });
    if (!response.ok) {
      setError('That display could not be saved. The password needs at least 12 characters.');
      return;
    }
    setNotice('Display saved. Open its page on the screen and sign in with the display account.');
    setDisplayForm((current) => ({ ...current, password: '' }));
    await load();
  };

  const assign = async (display: SignageDisplay, contentId: string) => {
    setError('');
    const response = await apiFetch(`/api/v1/signage/displays/${display.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        name: display.name,
        slug: display.slug,
        username: display.username,
        kind: display.kind,
        contentId: contentId || null,
      }),
    });
    if (!response.ok) {
      setError('That display could not be updated');
      return;
    }
    await load();
  };

  if (!desk && !error) return <PageSkeleton label="Opening digital signage" />;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-kicker">Screens</div>
          <h1 className="page-title">Digital signage</h1>
          <p className="page-lead">
            Each display is a fullscreen page with its own username and password. The kitchen ticket board stays at Kitchen.
            A kitchen signage screen is a separate page for content.
          </p>
        </div>
      </div>

      {error && <div className="banner-error mt-4" role="alert">{error}</div>}
      {notice && <output className="banner-ok mt-4 block">{notice}</output>}

      <section className="card mt-6">
        <h2 className="text-lg font-semibold">Content</h2>
        <form className="mt-4 grid gap-3 md:grid-cols-2" onSubmit={(event) => void saveContent(event)}>
          <label className="block text-sm">Name
            <input className="input mt-1" value={contentForm.name} onChange={(e) => setContentForm({ ...contentForm, name: e.target.value })} required />
          </label>
          <label className="block text-sm">Type
            <select className="input mt-1" value={contentForm.kind} onChange={(e) => setContentForm({ ...contentForm, kind: e.target.value as ContentKind })}>
              {KINDS.map((kind) => <option key={kind} value={kind}>{kind.toLowerCase()}</option>)}
            </select>
          </label>
          {contentForm.kind === 'TEXT' && (
            <label className="block text-sm md:col-span-2">Message
              <textarea className="input mt-1" rows={3} value={contentForm.text} onChange={(e) => setContentForm({ ...contentForm, text: e.target.value })} required />
            </label>
          )}
          {contentForm.kind === 'SLIDESHOW' && (
            <label className="block text-sm md:col-span-2">Image addresses, one https URL per line
              <textarea className="input mt-1" rows={4} value={contentForm.images} onChange={(e) => setContentForm({ ...contentForm, images: e.target.value })} required />
            </label>
          )}
          {contentForm.kind !== 'TEXT' && contentForm.kind !== 'SLIDESHOW' && (
            <label className="block text-sm md:col-span-2">https address
              <input className="input mt-1" value={contentForm.url} onChange={(e) => setContentForm({ ...contentForm, url: e.target.value })} required />
            </label>
          )}
          <label className="block text-sm">Layout
            <select className="input mt-1" value={contentForm.fit} onChange={(e) => setContentForm({ ...contentForm, fit: e.target.value as Fit })}>
              {FITS.map((fit) => <option key={fit} value={fit}>{fit.toLowerCase()}</option>)}
            </select>
          </label>
          <label className="block text-sm">Scale percent
            <input className="input mt-1" type="number" min={25} max={200} value={contentForm.scalePercent} onChange={(e) => setContentForm({ ...contentForm, scalePercent: e.target.value })} />
          </label>
          <button className="btn btn-primary" type="submit">Save content</button>
        </form>
        <ul className="mt-4 grid gap-2">
          {(desk?.contents ?? []).map((content) => (
            <li key={content.id} className="text-sm">{content.name} · {content.kind.toLowerCase()} · {content.fit.toLowerCase()} · {content.scalePercent}%</li>
          ))}
        </ul>
      </section>

      <section className="card mt-6">
        <h2 className="text-lg font-semibold">Displays</h2>
        <form className="mt-4 grid gap-3 md:grid-cols-2" onSubmit={(event) => void saveDisplay(event)}>
          <label className="block text-sm">Name
            <input className="input mt-1" value={displayForm.name} onChange={(e) => setDisplayForm({ ...displayForm, name: e.target.value })} required />
          </label>
          <label className="block text-sm">Page path
            <input className="input mt-1" value={displayForm.slug} onChange={(e) => setDisplayForm({ ...displayForm, slug: e.target.value })} required />
          </label>
          <label className="block text-sm">Display username
            <input className="input mt-1" value={displayForm.username} onChange={(e) => setDisplayForm({ ...displayForm, username: e.target.value })} required />
          </label>
          <label className="block text-sm">Display password
            <input className="input mt-1" type="password" value={displayForm.password} onChange={(e) => setDisplayForm({ ...displayForm, password: e.target.value })} required minLength={12} />
          </label>
          <label className="block text-sm">Screen
            <select className="input mt-1" value={displayForm.kind} onChange={(e) => setDisplayForm({ ...displayForm, kind: e.target.value as DisplayKind })}>
              <option value="KITCHEN">Kitchen content screen</option>
              <option value="FRONT_DESK">Front desk screen</option>
            </select>
          </label>
          <label className="block text-sm">Content
            <select className="input mt-1" value={displayForm.contentId} onChange={(e) => setDisplayForm({ ...displayForm, contentId: e.target.value })}>
              <option value="">None yet</option>
              {(desk?.contents ?? []).map((content) => <option key={content.id} value={content.id}>{content.name}</option>)}
            </select>
          </label>
          <button className="btn btn-primary" type="submit">Create display</button>
        </form>
        <ul className="mt-4 grid gap-3">
          {(desk?.displays ?? []).map((display) => (
            <li key={display.id} className="rounded border border-[color:var(--line)] p-3">
              <div className="font-medium">{display.name}</div>
              <div className="text-sm">{display.kind === 'KITCHEN' ? 'Kitchen content screen' : 'Front desk screen'} · <a href={display.url} target="_blank" rel="noreferrer">{display.url}</a></div>
              <label className="mt-2 block text-sm">Showing
                <select className="input mt-1" value={display.contentId ?? ''} onChange={(e) => void assign(display, e.target.value)}>
                  <option value="">None</option>
                  {(desk?.contents ?? []).map((content) => <option key={content.id} value={content.id}>{content.name}</option>)}
                </select>
              </label>
            </li>
          ))}
        </ul>
      </section>

      <section className="card mt-6">
        <h2 className="text-lg font-semibold">Connected screens</h2>
        <p className="mt-2 text-sm">A screen is connected when it has checked in during the last 45 seconds.</p>
        <table className="mt-4 w-full text-left text-sm">
          <thead>
            <tr>
              <th>Status</th>
              <th>Display</th>
              <th>Device id</th>
              <th>Session id</th>
              <th>Last seen</th>
            </tr>
          </thead>
          <tbody>
            {(desk?.devices ?? []).map((device) => {
              const display = desk?.displays.find((item) => item.id === device.displayId);
              return (
                <tr key={device.sessionId}>
                  <td>{device.connected ? 'Connected' : 'Stale'}</td>
                  <td>{display?.name ?? 'Unknown display'}</td>
                  <td>{device.deviceId}</td>
                  <td>{device.sessionId}</td>
                  <td>{new Date(device.lastSeenAt).toLocaleString('en-IN')}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {(desk?.devices.length ?? 0) === 0 && <p className="mt-3 text-sm">No screen has signed in yet.</p>}
      </section>
    </div>
  );
}
