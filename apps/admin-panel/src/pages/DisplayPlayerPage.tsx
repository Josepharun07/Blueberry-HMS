import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import { getApiUrl } from '../lib/api/config';

interface PlayerContent {
  id: string;
  name: string;
  kind: 'VIDEO' | 'IMAGE' | 'SLIDESHOW' | 'MUSIC' | 'WEBSITE' | 'TEXT';
  payload: Record<string, unknown>;
  fit: 'FIT' | 'FILL' | 'STRETCH';
  scalePercent: number;
}

interface PlayerState {
  sessionId: string;
  deviceId: string;
  display: { name: string; slug: string; kind: string };
  content: PlayerContent | null;
}

const TOKEN_KEY = 'bh-display-token';
const DEVICE_KEY = 'bh-display-device';

function deviceId() {
  const existing = localStorage.getItem(DEVICE_KEY);
  if (existing) return existing;
  const created = crypto.randomUUID();
  localStorage.setItem(DEVICE_KEY, created);
  return created;
}

function objectFit(fit: PlayerContent['fit']): CSSProperties['objectFit'] {
  if (fit === 'FILL') return 'cover';
  if (fit === 'STRETCH') return 'fill';
  return 'contain';
}

export function DisplayPlayerPage() {
  const { slug = '' } = useParams();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [state, setState] = useState<PlayerState | null>(null);
  const [slide, setSlide] = useState(0);

  const readSession = async (token: string) => {
    const response = await fetch(getApiUrl('/api/v1/signage/player/session'), {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) {
      localStorage.removeItem(TOKEN_KEY);
      setState(null);
      return;
    }
    setState(await response.json() as PlayerState);
  };

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) void readSession(token);
  }, [slug]);

  useEffect(() => {
    if (!state) return;
    const timer = window.setInterval(() => {
      const token = localStorage.getItem(TOKEN_KEY);
      if (token) void readSession(token);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [state?.sessionId]);

  const images = useMemo(() => {
    const payload = state?.content?.payload.images;
    return Array.isArray(payload) ? payload.filter((item): item is string => typeof item === 'string') : [];
  }, [state?.content]);

  useEffect(() => {
    if (state?.content?.kind !== 'SLIDESHOW' || images.length < 2) return;
    const seconds = Number(state.content.payload.intervalSeconds) || 8;
    const timer = window.setInterval(() => setSlide((current) => (current + 1) % images.length), seconds * 1000);
    return () => window.clearInterval(timer);
  }, [images.length, state?.content]);

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const response = await fetch(getApiUrl(`/api/v1/signage/player/${encodeURIComponent(slug)}/login`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, deviceId: deviceId() }),
    });
    if (!response.ok) {
      setError('This display could not sign in');
      return;
    }
    const data = await response.json() as PlayerState & { token: string };
    localStorage.setItem(TOKEN_KEY, data.token);
    setPassword('');
    setState(data);
  };

  if (!state) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0e3358] p-6 text-white">
        <form className="w-full max-w-sm" onSubmit={(event) => void login(event)}>
          <p className="text-sm uppercase tracking-wide">Blueberry Hills display</p>
          <h1 className="mt-2 text-2xl font-semibold">{slug || 'Display'}</h1>
          <label className="mt-6 block text-sm">Username
            <input className="input mt-1 text-black" value={username} onChange={(e) => setUsername(e.target.value)} required />
          </label>
          <label className="mt-3 block text-sm">Password
            <input className="input mt-1 text-black" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {error && <p className="mt-3 text-sm" role="alert">{error}</p>}
          <button className="btn btn-primary mt-4" type="submit">Open display</button>
        </form>
      </main>
    );
  }

  const content = state.content;
  const scale = (content?.scalePercent ?? 100) / 100;
  const fit = objectFit(content?.fit ?? 'FIT');
  const url = typeof content?.payload.url === 'string' ? content.payload.url : '';

  return (
    <main className="relative min-h-screen overflow-hidden bg-black text-white">
      <div className="absolute left-3 top-3 z-10 text-xs opacity-60">
        {state.display.name} · session {state.sessionId} · device {state.deviceId}
      </div>
      <div className="flex min-h-screen items-center justify-center" style={{ transform: `scale(${scale})` }}>
        {!content && <p>No content is assigned to this screen yet.</p>}
        {content?.kind === 'TEXT' && (
          <p className="max-w-4xl px-8 text-center text-5xl" style={{ color: String(content.payload.color ?? '#ffffff') }}>
            {String(content.payload.text ?? '')}
          </p>
        )}
        {content?.kind === 'IMAGE' && url && <img src={url} alt="" className="max-h-screen w-full" style={{ objectFit: fit }} />}
        {content?.kind === 'SLIDESHOW' && images[slide] && <img src={images[slide]} alt="" className="max-h-screen w-full" style={{ objectFit: fit }} />}
        {content?.kind === 'VIDEO' && url && <video className="h-screen w-screen" style={{ objectFit: fit }} src={url} autoPlay muted loop playsInline />}
        {content?.kind === 'MUSIC' && url && <audio src={url} autoPlay controls />}
        {content?.kind === 'WEBSITE' && url && <iframe title={content.name} src={url} className="h-screen w-screen border-0" />}
      </div>
    </main>
  );
}
