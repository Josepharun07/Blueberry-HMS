import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api/http';
import { PageSkeleton } from '../components/common/PageSkeleton';

interface Item {
  title: string;
  body: string;
}

const ROOM_TYPES = ['STANDARD', 'DELUXE', 'SUITE', 'FAMILY', 'PRESIDENTIAL'] as const;
type RoomType = (typeof ROOM_TYPES)[number];

interface RoomCopy {
  type: RoomType;
  title: string;
  body: string;
  imageUrl: string;
}

interface GalleryImage {
  imageUrl: string;
  caption: string;
}

interface Section {
  title: string;
  body: string;
  imageUrl: string;
  linkLabel: string;
  linkUrl: string;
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
  highlights: Item[];
  announcement: string;
  announcementLink: string;
  heroKicker: string;
  heroCta: string;
  aboutKicker: string;
  aboutImageUrl: string;
  roomsTitle: string;
  roomTypes: RoomCopy[];
  galleryTitle: string;
  gallery: GalleryImage[];
  sections: Section[];
  faqTitle: string;
  faqs: Item[];
  bookingTitle: string;
  bookingIntro: string;
  lookupTitle: string;
  lookupIntro: string;
  contactAddress: string;
  footerText: string;
  seoTitle: string;
  seoDescription: string;
  hiddenSections: string[];
}

type TextKey = { [K in keyof SiteDraft]: SiteDraft[K] extends string ? K : never }[keyof SiteDraft];

interface SiteState {
  draft: SiteDraft;
  published: SiteDraft | null;
  publishedAt: string | null;
  draftVersion: number;
  publishedVersion: number;
  hasUnpublishedChanges: boolean;
}

interface Revision {
  version: number;
  note: string;
  publishedAt: string;
  heroTitle: string;
}

const TABS = [
  ['home', 'Opening'],
  ['about', 'About'],
  ['rooms', 'Rooms'],
  ['gallery', 'Gallery'],
  ['sections', 'Sections'],
  ['faq', 'Questions'],
  ['booking', 'Booking'],
  ['contact', 'Contact & search'],
  ['history', 'History'],
] as const;
type Tab = (typeof TABS)[number][0];

const TOGGLES: Array<[string, string]> = [
  ['about', 'About'],
  ['highlights', 'Highlights'],
  ['rooms', 'Rooms'],
  ['gallery', 'Gallery'],
  ['faq', 'Questions'],
  ['lookup', 'Request lookup'],
];

const PUBLIC_SITE = (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined) || 'https://blueberryhillsmunnar.in';
const IMAGE_HINT = 'An https image address, or blank to use the default photo.';
const LINK_HINT = 'An https address or a section such as #book.';

async function failure(response: Response, fallback: string) {
  const data = await response.json().catch(() => null) as { message?: unknown } | null;
  if (response.status === 400) return fallback;
  return typeof data?.message === 'string' ? data.message : fallback;
}

export function GuestSitePage() {
  const [state, setState] = useState<SiteState | null>(null);
  const [draft, setDraft] = useState<SiteDraft | null>(null);
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [tab, setTab] = useState<Tab>('home');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const accept = (next: SiteState) => {
    setState(next);
    setDraft(next.draft);
  };

  const loadRevisions = async () => {
    const response = await apiFetch('/api/v1/site/revisions');
    if (response.ok) setRevisions(await response.json() as Revision[]);
  };

  useEffect(() => {
    void (async () => {
      const response = await apiFetch('/api/v1/site');
      if (!response.ok) {
        setError('The website content could not be loaded');
        return;
      }
      accept(await response.json() as SiteState);
      await loadRevisions();
    })().catch(() => setError('The website content could not be loaded'));
  }, []);

  if (!draft || !state) {
    if (error) return <div className="page"><div className="banner-error" role="alert">{error}</div></div>;
    return <PageSkeleton variant="list" label="Loading the website content" />;
  }

  const dirty = JSON.stringify(draft) !== JSON.stringify(state.draft);

  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      setNotice(await work());
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : 'The website could not be updated');
    } finally {
      setBusy(false);
    }
  };

  const send = async (path: string, init: RequestInit, fallback: string) => {
    const response = await apiFetch(`/api/v1/site${path}`, init);
    if (!response.ok) throw new Error(await failure(response, fallback));
    const next = await response.json() as SiteState;
    accept(next);
    return next;
  };

  const saveDraft = () => send('', {
    method: 'PUT',
    headers: { 'x-draft-version': String(state.draftVersion) },
    body: JSON.stringify(draft),
  }, 'The draft could not be saved. Fill in required fields and use https addresses for images and links.');

  const save = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await saveDraft();
      return 'Draft saved. Publish when the public site should change.';
    });
  };

  const publish = () => run(async () => {
    const current = dirty ? await saveDraft() : state;
    await send('/publish', {
      method: 'POST',
      body: JSON.stringify({ note: note.trim() || undefined, draftVersion: current.draftVersion }),
    }, 'The website could not be published');
    setNote('');
    await loadRevisions();
    return 'The public website now shows this content.';
  });

  const discard = () => run(async () => {
    await send('/discard', { method: 'POST' }, 'The draft could not be discarded');
    return 'The draft now matches the published site.';
  });

  const restore = (version: number) => run(async () => {
    await send(`/revisions/${version}/restore`, { method: 'POST' }, 'That version could not be restored');
    return `Version ${version} is now the draft. Publish to put it live.`;
  });

  const set = <K extends keyof SiteDraft>(key: K, value: SiteDraft[K]) => setDraft({ ...draft, [key]: value });

  const text = (key: TextKey, label: string, max: number, options: { area?: boolean; hint?: string; required?: boolean } = {}) => (
    <Field
      id={`site-${key}`}
      label={label}
      value={draft[key]}
      max={max}
      area={options.area}
      hint={options.hint}
      required={options.required}
      onChange={(value) => set(key, value)}
    />
  );

  let status = `Live · version ${state.publishedVersion}`;
  if (dirty) status = 'Unsaved changes';
  else if (state.hasUnpublishedChanges) status = 'Draft not published';

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div className="page-kicker">Public site</div>
          <h1 className="page-title">Website content</h1>
          <p className="page-lead">
            Edit every part of the public website. Saving keeps a draft. Publishing is what guests see.
            {state.publishedAt ? ` Last published ${new Date(state.publishedAt).toLocaleString('en-IN')}.` : ' Nothing has been published yet.'}
          </p>
        </div>
        <a className="btn" href={PUBLIC_SITE} target="_blank" rel="noreferrer">Open public site</a>
      </div>

      <div className="card z-10 mt-4 md:sticky md:top-2 flex flex-wrap items-center gap-3 !p-3">
        <span className={`status-chip ${dirty || state.hasUnpublishedChanges ? 'tone-warn' : 'tone-ok'}`}>{status}</span>
        <label className="sr-only" htmlFor="publish-note">Publish note</label>
        <input id="publish-note" className="input min-w-40 flex-1" maxLength={200} placeholder="Note for this publish (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="btn" type="button" disabled={busy || (!dirty && !state.hasUnpublishedChanges)} onClick={() => void discard()}>Discard draft</button>
        <button className="btn" type="submit" form="site-editor" disabled={busy || !dirty}>Save draft</button>
        <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void publish()}>{busy ? 'Working…' : 'Publish'}</button>
      </div>

      {error && <div className="banner-error mt-4" role="alert">{error}</div>}
      {notice && <output className="banner-ok mt-4 block">{notice}</output>}

      <div className="tab-list mt-6" role="tablist" aria-label="Website sections">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`tab ${tab === id ? 'tab-active' : ''}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
        <form id="site-editor" onSubmit={save} className="min-w-0 space-y-4">
          {tab === 'home' && (
            <>
              <Panel title="Announcement bar">
                {text('announcement', 'Message', 160, { hint: 'Leave blank to hide the bar.' })}
                {text('announcementLink', 'Link', 500, { hint: LINK_HINT })}
              </Panel>
              <Panel title="Opening photo and headline">
                {text('heroKicker', 'Small label above the headline', 60, { hint: 'Blank shows the resort name and city.' })}
                {text('heroTitle', 'Headline', 120, { required: true })}
                {text('heroBody', 'Introduction', 600, { area: true, required: true })}
                {text('heroImageUrl', 'Photo address', 500, { hint: IMAGE_HINT })}
                <Thumb url={draft.heroImageUrl} />
                {text('heroCta', 'Booking button label', 40)}
              </Panel>
              <Panel title="Visible sections">
                <div className="grid gap-2 sm:grid-cols-2">
                  {TOGGLES.map(([id, label]) => (
                    <label key={id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={!draft.hiddenSections.includes(id)}
                        onChange={(e) => set('hiddenSections', e.target.checked
                          ? draft.hiddenSections.filter((item) => item !== id)
                          : [...draft.hiddenSections, id])}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </Panel>
            </>
          )}

          {tab === 'about' && (
            <>
              <Panel title="About the resort">
                {text('aboutKicker', 'Small label', 60)}
                {text('aboutTitle', 'Title', 120, { required: true })}
                {text('aboutBody', 'Text', 1200, { area: true, required: true })}
                {text('aboutImageUrl', 'Photo address', 500, { hint: IMAGE_HINT })}
                <Thumb url={draft.aboutImageUrl} />
              </Panel>
              <Panel title="Highlights">
                <ItemList name="Highlight" items={draft.highlights} max={6} titleMax={80} bodyMax={280} onChange={(items) => set('highlights', items)} />
              </Panel>
            </>
          )}

          {tab === 'rooms' && (
            <>
              <Panel title="Rooms introduction">
                {text('roomsTitle', 'Title', 120)}
                {text('roomsIntro', 'Introduction', 400, { area: true, required: true })}
              </Panel>
              <Panel title="Room type cards">
                <p className="text-sm text-[color:var(--ink-soft)]">Rates and availability still come from the room list.</p>
                {ROOM_TYPES.map((type) => {
                  const room = draft.roomTypes.find((item) => item.type === type) ?? { type, title: '', body: '', imageUrl: '' };
                  const update = (patch: Partial<RoomCopy>) => {
                    const next = { ...room, ...patch };
                    const others = draft.roomTypes.filter((item) => item.type !== type);
                    set('roomTypes', next.title || next.body || next.imageUrl ? [...others, next] : others);
                  };
                  return (
                    <fieldset key={type} className="space-y-2 rounded-lg border border-[color:var(--line)] p-3">
                      <legend className="px-1 text-sm font-medium">{type.charAt(0) + type.slice(1).toLowerCase()}</legend>
                      <Field id={`room-${type}-title`} label="Name" value={room.title} max={80} onChange={(title) => update({ title })} />
                      <Field id={`room-${type}-body`} label="Description" value={room.body} max={280} area onChange={(body) => update({ body })} />
                      <Field id={`room-${type}-image`} label="Photo address" value={room.imageUrl} max={500} onChange={(imageUrl) => update({ imageUrl })} />
                      <Thumb url={room.imageUrl} />
                    </fieldset>
                  );
                })}
              </Panel>
            </>
          )}

          {tab === 'gallery' && (
            <Panel title="Photo gallery">
              {text('galleryTitle', 'Title', 120)}
              <ListEditor
                name="Photo"
                items={draft.gallery}
                max={12}
                empty={{ imageUrl: '', caption: '' }}
                onChange={(items) => set('gallery', items)}
                render={(item, index, update) => (
                  <>
                    <Field id={`gallery-${index}-url`} label="Photo address" value={item.imageUrl} max={500} required onChange={(imageUrl) => update({ imageUrl })} />
                    <Thumb url={item.imageUrl} />
                    <Field id={`gallery-${index}-caption`} label="Caption" value={item.caption} max={120} onChange={(caption) => update({ caption })} />
                  </>
                )}
              />
            </Panel>
          )}

          {tab === 'sections' && (
            <Panel title="Extra sections">
              <p className="text-sm text-[color:var(--ink-soft)]">Use these for dining, activities, offers, or directions. They appear after the rooms.</p>
              <ListEditor
                name="Section"
                items={draft.sections}
                max={8}
                empty={{ title: '', body: '', imageUrl: '', linkLabel: '', linkUrl: '' }}
                onChange={(items) => set('sections', items)}
                render={(item, index, update) => (
                  <>
                    <Field id={`section-${index}-title`} label="Title" value={item.title} max={120} required onChange={(title) => update({ title })} />
                    <Field id={`section-${index}-body`} label="Text" value={item.body} max={1200} area required onChange={(body) => update({ body })} />
                    <Field id={`section-${index}-image`} label="Photo address" value={item.imageUrl} max={500} onChange={(imageUrl) => update({ imageUrl })} />
                    <Thumb url={item.imageUrl} />
                    <div className="grid gap-3 md:grid-cols-2">
                      <Field id={`section-${index}-label`} label="Button label" value={item.linkLabel} max={40} onChange={(linkLabel) => update({ linkLabel })} />
                      <Field id={`section-${index}-link`} label="Button link" value={item.linkUrl} max={500} hint={LINK_HINT} onChange={(linkUrl) => update({ linkUrl })} />
                    </div>
                  </>
                )}
              />
            </Panel>
          )}

          {tab === 'faq' && (
            <Panel title="Frequently asked questions">
              {text('faqTitle', 'Title', 120)}
              <ItemList name="Question" items={draft.faqs} max={12} titleMax={160} bodyMax={800} titleLabel="Question" bodyLabel="Answer" onChange={(items) => set('faqs', items)} />
            </Panel>
          )}

          {tab === 'booking' && (
            <>
              <Panel title="Booking section">
                {text('bookingTitle', 'Title', 120)}
                {text('bookingIntro', 'Introduction', 400, { area: true })}
              </Panel>
              <Panel title="Request lookup">
                {text('lookupTitle', 'Title', 120)}
                {text('lookupIntro', 'Introduction', 400, { area: true })}
              </Panel>
            </>
          )}

          {tab === 'contact' && (
            <>
              <Panel title="Contact and footer">
                {text('contactEmail', 'Email', 120, { required: true })}
                {text('contactPhone', 'Phone', 30)}
                {text('contactAddress', 'Address', 240, { area: true })}
                {text('footerText', 'Footer text', 240, { area: true })}
              </Panel>
              <Panel title="Search engines">
                {text('seoTitle', 'Page title', 70)}
                {text('seoDescription', 'Page description', 170, { area: true })}
              </Panel>
            </>
          )}

          {tab === 'history' && (
            <Panel title="Published versions">
              {revisions.length === 0 && <p className="text-sm text-[color:var(--ink-soft)]">Versions appear here after the first publish.</p>}
              <ul className="divide-y divide-[color:var(--line)]">
                {revisions.map((revision) => (
                  <li key={revision.version} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="font-medium">
                        Version {revision.version}
                        {revision.version === state.publishedVersion && <span className="status-chip ml-2 tone-ok">Live</span>}
                      </div>
                      <div className="text-sm text-[color:var(--ink-soft)]">{revision.note || revision.heroTitle}</div>
                      <div className="text-xs text-[color:var(--ink-soft)]">{new Date(revision.publishedAt).toLocaleString('en-IN')}</div>
                    </div>
                    <button type="button" className="btn" disabled={busy} onClick={() => void restore(revision.version)}>Restore to draft</button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </form>

        <aside className="xl:sticky xl:top-24 xl:self-start" aria-label="Draft preview">
          <div className="page-kicker mb-2">Draft preview</div>
          <Preview draft={draft} />
          <p className="mt-2 text-xs text-[color:var(--ink-soft)]">This preview follows the public page sections, photos, gallery, and questions. Publishing is still what guests see.</p>
        </aside>
      </div>
    </div>
  );
}

function keyed(items: Item[]) {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const base = `${item.title}|${item.body}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return { item, key: `${base}#${count}` };
  });
}

function httpsUrl(value: string) {
  return /^https:\/\/[^\s]+$/.test(value) ? value : '';
}

function Preview({ draft }: Readonly<{ draft: SiteDraft }>) {
  const shown = (id: string) => !draft.hiddenSections.includes(id);
  const hero = httpsUrl(draft.heroImageUrl);
  const about = httpsUrl(draft.aboutImageUrl);
  const gallery = draft.gallery.filter((item) => httpsUrl(item.imageUrl));
  return (
    <div className="site-preview max-h-[80vh] overflow-auto rounded-[12px] border border-[#d3e2ef] bg-[#f4f8fc] text-[#0c2744]">
      {draft.announcement && <div className="bg-[#1a4f8b] px-3 py-1.5 text-center text-xs text-white">{draft.announcement}</div>}
      <div
        className="bg-[#0e3358] bg-cover bg-center p-5 text-white"
        style={hero ? { backgroundImage: `linear-gradient(rgba(12,39,68,.45), rgba(12,39,68,.7)), url("${hero}")` } : undefined}
      >
        <div className="text-[10px] uppercase tracking-widest">{draft.heroKicker || 'Blueberry Hills · Munnar'}</div>
        <div className="mt-2 font-serif text-2xl leading-tight">{draft.heroTitle}</div>
        <p className="mt-2 text-xs text-white/85">{draft.heroBody}</p>
        <span className="mt-3 inline-block rounded-full bg-white px-3 py-1 text-xs text-[#0e3358]">{draft.heroCta || 'Reserve a stay'}</span>
      </div>
      <div className="space-y-5 p-4 text-xs">
        {shown('about') && (
          <section className="space-y-2">
            {about && <img src={about} alt="" className="h-28 w-full rounded-lg object-cover" referrerPolicy="no-referrer" />}
            <div className="text-[10px] uppercase tracking-widest text-[#3d5a73]">{draft.aboutKicker || 'The resort'}</div>
            <div className="font-serif text-lg">{draft.aboutTitle}</div>
            <p className="whitespace-pre-wrap text-[#3d5a73]">{draft.aboutBody}</p>
          </section>
        )}
        {shown('highlights') && draft.highlights.length > 0 && (
          <section className="grid grid-cols-1 gap-2">
            {keyed(draft.highlights).map(({ item, key }) => (
              <article key={key} className="rounded-[8px] bg-white p-2">
                <div className="font-medium">{item.title}</div>
                <p className="mt-1 text-[#3d5a73]">{item.body}</p>
              </article>
            ))}
          </section>
        )}
        {shown('rooms') && (
          <section className="space-y-2">
            <div className="font-serif text-lg">{draft.roomsTitle || 'Choose a room type'}</div>
            <p className="text-[#3d5a73]">{draft.roomsIntro}</p>
            <div className="grid grid-cols-2 gap-2">
              {draft.roomTypes.map((room) => (
                <article key={room.type} className="overflow-hidden rounded-[8px] bg-white">
                  {httpsUrl(room.imageUrl) && <img src={room.imageUrl} alt="" className="h-16 w-full object-cover" referrerPolicy="no-referrer" />}
                  <div className="p-2">
                    <div className="font-medium">{room.title || room.type}</div>
                    {room.body && <p className="mt-1 text-[#3d5a73]">{room.body}</p>}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
        {draft.sections.map((section, index) => {
          const image = httpsUrl(section.imageUrl);
          return (
            <section key={`${section.title}-${index}`} className="space-y-2">
              {image && <img src={image} alt="" className="h-24 w-full rounded-lg object-cover" referrerPolicy="no-referrer" />}
              <div className="font-serif text-lg">{section.title}</div>
              <p className="whitespace-pre-wrap text-[#3d5a73]">{section.body}</p>
              {section.linkLabel && <span className="inline-block rounded-full bg-[#0e3358] px-3 py-1 text-white">{section.linkLabel}</span>}
            </section>
          );
        })}
        {shown('gallery') && gallery.length > 0 && (
          <section className="space-y-2">
            <div className="font-serif text-lg">{draft.galleryTitle || 'Around the hills'}</div>
            <div className="grid grid-cols-2 gap-2">
              {gallery.map((item, index) => (
                <figure key={`${item.imageUrl}-${index}`}>
                  <img src={item.imageUrl} alt={item.caption} className="h-20 w-full rounded-lg object-cover" referrerPolicy="no-referrer" />
                  {item.caption && <figcaption className="mt-1 text-[#3d5a73]">{item.caption}</figcaption>}
                </figure>
              ))}
            </div>
          </section>
        )}
        {shown('faq') && draft.faqs.length > 0 && (
          <section className="space-y-2">
            <div className="font-serif text-lg">{draft.faqTitle || 'Good to know'}</div>
            {keyed(draft.faqs).map(({ item, key }) => (
              <details key={key} className="rounded-[8px] bg-white p-2">
                <summary className="font-medium">{item.title}</summary>
                <p className="mt-1 whitespace-pre-wrap text-[#3d5a73]">{item.body}</p>
              </details>
            ))}
          </section>
        )}
        <section className="space-y-1">
          <div className="font-serif text-lg">{draft.bookingTitle || 'Find an open room'}</div>
          <p className="text-[#3d5a73]">{draft.bookingIntro || 'Search dates, review the quoted total, then send a reservation request.'}</p>
        </section>
        {shown('lookup') && (
          <section className="space-y-1">
            <div className="font-serif text-lg">{draft.lookupTitle || 'Look up a request'}</div>
            <p className="text-[#3d5a73]">{draft.lookupIntro}</p>
          </section>
        )}
        <footer className="border-t border-[#d3e2ef] pt-2 text-[#3d5a73]">
          {draft.footerText && <p>{draft.footerText}</p>}
          {draft.contactAddress && <p>{draft.contactAddress}</p>}
          <p>{draft.contactEmail}{draft.contactPhone ? ` · ${draft.contactPhone}` : ''}</p>
        </footer>
      </div>
    </div>
  );
}

function Panel({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <section className="card space-y-3">
      <h2 className="text-lg">{title}</h2>
      {children}
    </section>
  );
}

function Thumb({ url }: Readonly<{ url: string }>) {
  if (!/^https:\/\/[^\s]+$/.test(url)) return null;
  return <img src={url} alt="" className="h-28 w-48 rounded-lg object-cover" loading="lazy" referrerPolicy="no-referrer" />;
}

function ListEditor<T extends object>({ name, items, max, empty, onChange, render }: Readonly<{
  name: string;
  items: T[];
  max: number;
  empty: T;
  onChange: (items: T[]) => void;
  render: (item: T, index: number, update: (patch: Partial<T>) => void) => ReactNode;
}>) {
  const keys = useRef<string[]>([]);
  while (keys.current.length < items.length) keys.current.push(crypto.randomUUID());
  keys.current.length = items.length;
  const move = (index: number, by: number) => {
    const next = [...items];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item);
    const [key] = keys.current.splice(index, 1);
    keys.current.splice(index + by, 0, key);
    onChange(next);
  };
  return (
    <div className="space-y-3">
      {items.length === 0 && <p className="text-sm text-[color:var(--ink-soft)]">Nothing here yet.</p>}
      {items.map((item, index) => (
        <div key={keys.current[index]} className="space-y-2 rounded-lg border border-[color:var(--line)] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">{name} {index + 1}</span>
            <div className="flex gap-1">
              <button type="button" className="btn !px-2" aria-label={`Move ${name} ${index + 1} up`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={14} /></button>
              <button type="button" className="btn !px-2" aria-label={`Move ${name} ${index + 1} down`} disabled={index === items.length - 1} onClick={() => move(index, 1)}><ArrowDown size={14} /></button>
              <button type="button" className="btn !px-2" aria-label={`Remove ${name} ${index + 1}`} onClick={() => {
                keys.current.splice(index, 1);
                onChange(items.filter((_, i) => i !== index));
              }}><Trash2 size={14} /></button>
            </div>
          </div>
          {render(item, index, (patch) => onChange(items.map((row, i) => (i === index ? { ...row, ...patch } : row))))}
        </div>
      ))}
      <button type="button" className="btn inline-flex items-center gap-1" disabled={items.length >= max} onClick={() => onChange([...items, { ...empty }])}>
        <Plus size={14} /> Add {name.toLowerCase()}
      </button>
    </div>
  );
}

function ItemList({ name, items, max, titleMax, bodyMax, titleLabel = 'Title', bodyLabel = 'Text', onChange }: Readonly<{
  name: string;
  items: Item[];
  max: number;
  titleMax: number;
  bodyMax: number;
  titleLabel?: string;
  bodyLabel?: string;
  onChange: (items: Item[]) => void;
}>) {
  return (
    <ListEditor
      name={name}
      items={items}
      max={max}
      empty={{ title: '', body: '' }}
      onChange={onChange}
      render={(item, index, update) => (
        <>
          <Field id={`${name}-${index}-title`} label={titleLabel} value={item.title} max={titleMax} required onChange={(title) => update({ title })} />
          <Field id={`${name}-${index}-body`} label={bodyLabel} value={item.body} max={bodyMax} area required onChange={(body) => update({ body })} />
        </>
      )}
    />
  );
}

function Field({ id, label, value, onChange, hint, max, area, required }: Readonly<{
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  max: number;
  area?: boolean;
  required?: boolean;
}>) {
  const props = { id, value, maxLength: max, required };
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label className="label" htmlFor={id}>{label}</label>
        <span className="text-xs text-[color:var(--ink-soft)]">{value.length}/{max}</span>
      </div>
      {area
        ? <textarea {...props} className="input min-h-24 py-2" onChange={(event) => onChange(event.target.value)} />
        : <input {...props} className="input" onChange={(event) => onChange(event.target.value)} />}
      {hint && <p className="mt-1 text-xs text-[color:var(--ink-soft)]">{hint}</p>}
    </div>
  );
}
