import { useRef, useState } from "react";
import { Camera, Loader2, ArrowRight, CheckCircle2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { extractFromPhoto, type PhotoExtraction } from "../lib/anthropic";
import { cn } from "../lib/utils";

type Mode = "choose" | "extracting" | "confirm";

interface IntakePhotoStepProps {
  onResolved: (prefill: Partial<PhotoExtraction> | null) => void;
}

export function IntakePhotoStep({ onResolved }: IntakePhotoStepProps) {
  const [mode, setMode] = useState<Mode>("choose");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<PhotoExtraction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handlePhotoSelected(file: File) {
    setMode("extracting");
    setError(null);
    setPreviewUrl(URL.createObjectURL(file));
    try {
      const result = await extractFromPhoto(file);
      setExtracted(result);
      setMode("confirm");
    } catch (e: any) {
      setError(e?.message ?? "Couldn't read that photo. Try another, or skip.");
      setMode("choose");
    }
  }

  function updateField<K extends keyof PhotoExtraction>(key: K, value: PhotoExtraction[K]) {
    if (!extracted) return;
    setExtracted({ ...extracted, [key]: value });
  }

  function handleConfirm() {
    if (!extracted) return;
    const cleaned: Partial<PhotoExtraction> = {};
    (Object.keys(extracted) as (keyof PhotoExtraction)[]).forEach((k) => {
      const v = extracted[k];
      if (Array.isArray(v)) {
        if (v.length > 0) (cleaned as any)[k] = v;
      } else if (typeof v === "string" && v.trim()) {
        (cleaned as any)[k] = v.trim();
      }
    });
    onResolved(cleaned);
  }

  if (mode === "confirm" && extracted) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-2xl mx-auto px-4 py-8 space-y-6"
      >
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-accent-500">
          <CheckCircle2 className="w-3.5 h-3.5" /> Photo read
        </div>
        <h2 className="text-3xl font-bold tracking-tight text-ink-primary">
          Does this look right?
        </h2>
        <p className="text-sm text-ink-secondary">
          I pulled these from your photo. Fix anything wrong; clear a field and I'll ask in chat instead.
        </p>

        {previewUrl && (
          <img
            src={previewUrl}
            alt="Your product"
            className="w-full max-h-64 object-contain rounded-2xl border border-line-subtle bg-surface"
          />
        )}

        <div className="space-y-4">
          <Field label="What it is" value={extracted.productName} onChange={(v) => updateField("productName", v)} />
          <Field label="Customer's #1 frustration" value={extracted.primaryProblem} onChange={(v) => updateField("primaryProblem", v)} />
          <Field label="How yours solves it" value={extracted.uniqueSolution} onChange={(v) => updateField("uniqueSolution", v)} />
          <Field label="Who buys this" value={extracted.targetAudience} onChange={(v) => updateField("targetAudience", v)} />
          <Field label="Where it's used" value={extracted.useCase} onChange={(v) => updateField("useCase", v)} />
          <Field label="Compatibility / specs" value={extracted.compatibility} onChange={(v) => updateField("compatibility", v)} />
          <Field
            label="Key features (comma-separated)"
            value={extracted.keyFeatures.join(", ")}
            onChange={(v) =>
              updateField(
                "keyFeatures",
                v.split(",").map((s) => s.trim()).filter(Boolean),
              )
            }
          />
        </div>

        <div className="flex flex-col gap-3 pt-2">
          <button
            onClick={handleConfirm}
            className="w-full py-4 bg-accent-grad text-white font-bold rounded-xl shadow-lg shadow-accent-500/20 hover:opacity-90 transition-all active:scale-95 flex items-center justify-center gap-2"
          >
            Looks right — continue <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => onResolved(null)}
            className="w-full py-3 bg-surface border border-line-subtle text-ink-secondary text-sm font-medium rounded-xl hover:bg-elevated transition-colors"
          >
            Actually, skip the photo
          </button>
        </div>
      </motion.div>
    );
  }

  const busy = mode === "extracting";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-xl mx-auto px-4 py-12 space-y-6"
    >
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-accent-500">
        <span className="w-1.5 h-1.5 rounded-full bg-accent-500" /> Fast start
      </div>
      <h2 className="text-4xl font-bold tracking-tight text-ink-primary leading-tight">
        Snap one photo,<br />
        <em className="italic font-serif text-accent-500">skip the questions.</em>
      </h2>
      <p className="text-base text-ink-secondary leading-relaxed">
        Take or upload a quick shot of your product. I'll read it and only ask for what I can't see — usually 1-2 questions instead of 10.
      </p>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handlePhotoSelected(f);
          e.target.value = "";
        }}
      />

      <div className="flex flex-col gap-3 pt-2">
        <button
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
          className={cn(
            "w-full py-4 bg-accent-grad text-white font-bold rounded-xl shadow-lg shadow-accent-500/20 transition-all flex items-center justify-center gap-2",
            busy ? "opacity-70" : "hover:opacity-90 active:scale-95",
          )}
        >
          {busy ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Reading your photo…
            </>
          ) : (
            <>
              <Camera className="w-4 h-4" /> Take or upload a photo
            </>
          )}
        </button>
        <button
          disabled={busy}
          onClick={() => onResolved(null)}
          className="w-full py-3 bg-surface border border-line-subtle text-ink-secondary text-sm font-medium rounded-xl hover:bg-elevated transition-colors disabled:opacity-60"
        >
          Skip — I'll just chat
        </button>
      </div>

      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-sm text-danger bg-danger-bg border border-danger/30 rounded-lg p-3"
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      {busy && (
        <p className="text-xs text-ink-tertiary text-center italic">
          Usually a few seconds. Up to 30 on a slow connection.
        </p>
      )}
    </motion.div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-[11px] font-bold uppercase tracking-widest text-ink-tertiary">
        {label}
      </span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        className="w-full px-3 py-2.5 bg-surface border border-line-subtle rounded-lg text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-accent-500/40 resize-y"
      />
    </label>
  );
}
