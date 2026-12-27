import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface Highlight {
  title: string;
  body: string;
}

interface SiteDraft {
  heroTitle: string;
  heroBody: string;
  heroImageUrl: string;
  aboutTitle: string;
  aboutBody: string;
  contactEmail: string;
  contactPhone: string;
  roomsIntro: string;
  highlights: Highlight[];
}

export function GuestSitePage() {
  const [draft, setDraft] = useState<SiteDraft | null>(null);
  const [publishedAt, setPublishedAt] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const response = await apiFetch('/api/v1/site');
    if (!response.ok) {
      setError('The guest page could not be loaded');
      return;
    }
    const data = await response.json() as { draft: SiteDraft; publishedAt: string | null };
    setDraft(data.draft);
    setPublishedAt(data.publishedAt);
  };

  useEffect(() => {
    void load();
  }, []);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    setBusy(true);
    setError('');
    setNotice('');
    const response = await apiFetch('/api/v1/site', {
      method: 'PUT',
      body: JSON.stringify(draft),
    });
    setBusy(false);
    if (!response.ok) {
      setError('The guest page could not be saved. Check the text and the image address.');
      return;
    }
    const data = await response.json() as { draft: SiteDraft; publishedAt: string | null };
    setDraft(data.draft);
    setPublishedAt(data.publishedAt);
    setNotice('Draft saved. Publish when the public page should change.');
  };

  const publish = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    const response = await apiFetch('/api/v1/site/publish', { method: 'POST' });
    setBusy(false);
    if (!response.ok) {
      setError('The guest page could not be published');
      return;
    }
    const data = await response.json() as { publishedAt: string | null };
    setPublishedAt(data.publishedAt);
    setNotice('The public guest page now shows this draft.');
  };

  if (!draft) {
    if (error) return <div className="page"><div className="banner-error" role="alert">{error}</div></div>;
    return <PageSkeleton variant="list" label="Loading the guest page" />;
  }

  const setField = (field: keyof SiteDraft, value: string) => {
    setDraft({ ...draft, [field]: value });
  };

  return (
    <div className="page">
      <div className="page-kicker">Public site</div>
      <h1 className="page-title">Guest website</h1>
      <p className="mt-2 max-w-2xl text-sm text-[color:var(--ink-soft)]">
        Managers edit the public page here. Saving keeps a draft. Publishing is what guests see.
        {publishedAt ? ` Last published ${new Date(publishedAt).toLocaleString('en-IN')}.` : ' Nothing has been published yet, so the site shows the starting text.'}
      </p>
      {error && <div className="banner-error mt-4" role="alert">{error}</div>}
      {notice && <output className="banner-ok mt-4 block">{notice}</output>}

      <form onSubmit={(event) => void save(event)} className="mt-6 space-y-4">
        <section className="card space-y-3">
          <h2 className="text-lg">Opening</h2>
          <Field id="hero-title" label="Headline" value={draft.heroTitle} onChange={(value) => setField('heroTitle', value)} />
          <Area id="hero-body" label="Introduction" value={draft.heroBody} onChange={(value) => setField('heroBody', value)} />
          <Field id="hero-image" label="Photo address" value={draft.heroImageUrl} onChange={(value) => setField('heroImageUrl', value)} hint="Use an https image address, or leave this blank." />
        </section>
        <section className="card space-y-3">
          <h2 className="text-lg">About</h2>
          <Field id="about-title" label="About title" value={draft.aboutTitle} onChange={(value) => setField('aboutTitle', value)} />
          <Area id="about-body" label="About text" value={draft.aboutBody} onChange={(value) => setField('aboutBody', value)} />
          <Area id="rooms-intro" label="Rooms introduction" value={draft.roomsIntro} onChange={(value) => setField('roomsIntro', value)} />
        </section>
        <section className="card space-y-3">
          <h2 className="text-lg">Highlights</h2>
          {draft.highlights.map((item, index) => (
            <div key={index} className="grid gap-3 md:grid-cols-2">
              <Field
                id={`highlight-title-${index}`}
                label={`Highlight ${index + 1} title`}
                value={item.title}
                onChange={(value) => {
                  const highlights = draft.highlights.map((row, rowIndex) => rowIndex === index ? { ...row, title: value } : row);
                  setDraft({ ...draft, highlights });
                }}
              />
              <Field
                id={`highlight-body-${index}`}
                label={`Highlight ${index + 1} text`}
                value={item.body}
                onChange={(value) => {
                  const highlights = draft.highlights.map((row, rowIndex) => rowIndex === index ? { ...row, body: value } : row);
                  setDraft({ ...draft, highlights });
                }}
              />
            </div>
          ))}
        </section>
        <section className="card space-y-3">
          <h2 className="text-lg">Contact</h2>
          <Field id="contact-email" label="Email" value={draft.contactEmail} onChange={(value) => setField('contactEmail', value)} />
          <Field id="contact-phone" label="Phone" value={draft.contactPhone} onChange={(value) => setField('contactPhone', value)} />
        </section>
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-primary" type="submit" disabled={busy}>Save draft</button>
          <button className="btn" type="button" disabled={busy} onClick={() => void publish()}>Publish</button>
        </div>
      </form>
    </div>
  );
}

function Field({ id, label, value, onChange, hint }: { id: string; label: string; value: string; onChange: (value: string) => void; hint?: string }) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <input id={id} className="input" value={value} onChange={(event) => onChange(event.target.value)} />
      {hint && <p className="mt-1 text-xs text-[color:var(--ink-soft)]">{hint}</p>}
    </div>
  );
}

function Area({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <textarea id={id} className="input min-h-28 py-2" value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}
