import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Database, Loader2, Mic, RefreshCw, ShieldCheck } from "lucide-react";
import { adminApi, type DatasetPage, type DatasetSample } from "../../../shared/api/adminApi";
import { ApiError } from "../../../shared/api/httpClient";

const EMOTIONS = ["Angry", "Happy", "Neutral", "Sad"] as const;

function pct(confidence: number | null): string {
  return confidence == null ? "" : ` ${Math.round(confidence * 100)}%`;
}

/** Counts per emotion for one model, e.g. "Voice (SER): Angry 2 · Happy 5 · …". */
function CountRow({ label, counts }: { label: string; counts: Record<string, number> }) {
  return (
    <p className="text-sm text-slate-600">
      <span className="font-medium text-slate-800">{label}:</span>{" "}
      {EMOTIONS.map((e) => `${e} ${counts[e] ?? 0}`).join(" · ")}
    </p>
  );
}

/** One collected answer: photos, what each model read, and its voice on request. */
function SampleCard({ sample }: { sample: DatasetSample }) {
  const [audio, setAudio] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const loadVoice = () => {
    setLoading(true);
    setFailed(false);
    adminApi
      .getDatasetAudio(sample.sample_id)
      .then((res) => setAudio(res.data.audio))
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  };

  return (
    <li className="rounded-xl bg-white p-4 shadow-sm">
      <p className="text-sm font-semibold text-slate-900">
        Sample #{sample.sample_id} · Session #{sample.session_id} · Q{sample.question_index + 1}
      </p>
      <p className="text-xs text-slate-500">{new Date(sample.created_at).toLocaleString()}</p>

      {sample.face_photos.length > 0 ? (
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {sample.face_photos.map((src, i) => (
            <img
              key={i}
              src={src}
              alt={`Face photo ${i + 1} of sample ${sample.sample_id}`}
              className="h-20 w-20 shrink-0 rounded-lg object-cover"
            />
          ))}
        </div>
      ) : (
        <p className="mt-3 text-xs text-slate-400">No face photos for this answer.</p>
      )}

      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-lg bg-slate-50 px-3 py-2">
          <dt className="text-xs text-slate-500">Face (FER)</dt>
          <dd className="font-medium text-slate-800">{(sample.fer_emotion ?? "—") + pct(sample.fer_confidence)}</dd>
        </div>
        <div className="rounded-lg bg-slate-50 px-3 py-2">
          <dt className="text-xs text-slate-500">Voice (SER)</dt>
          <dd className="font-medium text-slate-800">{(sample.ser_emotion ?? "—") + pct(sample.ser_confidence)}</dd>
        </div>
      </dl>

      <div className="mt-3">
        {audio ? (
          <audio controls autoPlay src={audio} className="w-full" aria-label={`Voice of sample ${sample.sample_id}`} />
        ) : sample.audio_bytes > 0 ? (
          <button
            onClick={loadVoice}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-60"
          >
            {loading ? <Loader2 size={15} className="animate-spin" /> : <Mic size={15} />} Play voice
          </button>
        ) : (
          <p className="text-xs text-slate-400">No voice recording.</p>
        )}
        {failed && <p className="mt-1 text-xs text-red-600">Couldn't load the voice. Try again.</p>}
      </div>
    </li>
  );
}

/**
 * Admin: the collected face photos and voices (FER / SER samples) for building a
 * local training dataset. Session numbers only — no names.
 */
export default function AdminDatasets() {
  const [page, setPage] = useState(1);
  const [refreshes, setRefreshes] = useState(0);
  const [data, setData] = useState<DatasetPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestKey = `${page}|${refreshes}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;
    adminApi
      .listDatasets(page)
      .then((res) => {
        if (cancelled) return;
        setData(res.data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Couldn't load the collected samples.");
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(requestKey);
      });
    return () => {
      cancelled = true;
    };
  }, [page, requestKey]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="space-y-5">
      <p className="flex items-start gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900">
        <ShieldCheck size={18} className="mt-0.5 shrink-0" />
        <span>
          Face photos and voices collected after each interview, to build a local training dataset. Samples show session numbers only — no
          names. Collect only from students who agreed to it.
        </span>
      </p>

      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl bg-white p-4 shadow-sm">
        <div className="space-y-1">
          <p className="flex items-center gap-2 font-semibold text-slate-900">
            <Database size={18} /> {data ? `${data.total} sample${data.total === 1 ? "" : "s"} collected` : "Collected samples"}
          </p>
          {data && (
            <p className={`text-sm font-medium ${data.collecting ? "text-emerald-700" : "text-slate-500"}`}>
              Collection is {data.collecting ? "ON" : "OFF"}
            </p>
          )}
          {data && <CountRow label="Face (FER)" counts={data.counts.fer} />}
          {data && <CountRow label="Voice (SER)" counts={data.counts.ser} />}
        </div>
        <button
          onClick={() => setRefreshes((n) => n + 1)}
          className="rounded-lg bg-slate-100 px-3 py-2 text-slate-600 hover:bg-slate-200"
          aria-label="Refresh samples"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {!loading && !error && data?.samples.length === 0 && (
        <p className="rounded-xl bg-white px-4 py-8 text-center text-sm text-slate-500 shadow-sm">No samples collected yet.</p>
      )}

      {data && data.samples.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.samples.map((s) => (
            <SampleCard key={s.sample_id} sample={s} />
          ))}
        </ul>
      )}

      {data && pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="flex items-center gap-1 rounded-lg bg-white px-3 py-2 shadow-sm disabled:opacity-40"
          >
            <ChevronLeft size={16} /> Newer
          </button>
          <span className="text-slate-600">
            Page {page} of {pages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(pages, p + 1))}
            disabled={page >= pages}
            className="flex items-center gap-1 rounded-lg bg-white px-3 py-2 shadow-sm disabled:opacity-40"
          >
            Older <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
