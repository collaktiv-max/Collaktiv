"use client";

import { useRef, useState } from "react";
import {
  Barcode,
  Check,
  Crown,
  ImagePlus,
  Loader2,
  RefreshCw,
  Smartphone,
  Sparkles,
  Ticket,
  TrendingUp,
  Wand2,
  X,
} from "lucide-react";
import { Field, Input, Textarea } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { OfferPreviewPhone } from "./OfferPreviewPhone";
import { wait } from "@/lib/ai-mock";
import type { OfferSuggestion } from "@/lib/offer-ai";
import { calcPointsCost } from "@/lib/points";
import type { Category, DiscountType, PackageTier, RedemptionMethod } from "@/lib/types";

// Tecken som inte lätt förväxlas med varandra (inget 0/O eller 1/I).
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateDiscountCode(): string {
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export interface OfferFormValues {
  title: string;
  description: string;
  discountType: DiscountType;
  discountValue: string;
  discountValueKr: number;
  pointsCost: number;
  validTo: string;
  terms: string;
  imageEmoji: string;
  imageDataUrl?: string;
  imageOptimized?: boolean;
  redemptionMethod: RedemptionMethod;
  barcodeDataUrl?: string;
  discountCode?: string;
  redirectUrl?: string;
  limitedToOnePerUser: boolean;
}

const EMOJI_OPTIONS = ["🛍️", "☕", "🍔", "💪", "🎬", "✂️", "🌿", "🎁", "✨", "🥗"];

const TIER_OPTIONS: { id: PackageTier; label: string; tagline: string }[] = [
  { id: "standard", label: "Standard", tagline: "Så ser erbjudandet ut idag" },
  { id: "premium", label: "Premium", tagline: "Grön kant, prioriterad placering + Veckans erbjudande" },
];

const DISCOUNT_TYPE_OPTIONS: { id: DiscountType; label: string }[] = [
  { id: "procent", label: "Procent" },
  { id: "belopp", label: "Kronor" },
  { id: "erbjudande", label: "Fritt erbjudande" },
];

const REDEMPTION_METHOD_OPTIONS: {
  id: RedemptionMethod;
  label: string;
  tagline: string;
  icon: typeof Smartphone;
}[] = [
  {
    id: "app",
    label: "I appen",
    tagline: "Resenären visar en sida i appen som personalen bekräftar i kassan",
    icon: Smartphone,
  },
  {
    id: "streckkod",
    label: "Streckkod",
    tagline: "Ladda upp en streckkod som skannas i ert kassasystem",
    icon: Barcode,
  },
  {
    id: "rabattkod",
    label: "Rabattkod",
    tagline: "Resenären får en kod och skickas till er egen webbplats",
    icon: Ticket,
  },
];

export function OfferForm({
  initial,
  companyName,
  category,
  initialTier = "standard",
  onSave,
  saveLabel = "Spara utkast",
  saving = false,
}: {
  initial: OfferFormValues;
  companyName: string;
  category: Category;
  initialTier?: PackageTier;
  onSave: (values: OfferFormValues) => void;
  saveLabel?: string;
  saving?: boolean;
}) {
  const [values, setValues] = useState<OfferFormValues>(initial);
  const [previewTier, setPreviewTier] = useState<PackageTier>(initialTier);
  const [suggestions, setSuggestions] = useState<OfferSuggestion[] | null>(null);
  const [shownTitles, setShownTitles] = useState<string[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);
  const [improving, setImproving] = useState(false);
  const [improveError, setImproveError] = useState<string | null>(null);
  const [optimizingImage, setOptimizingImage] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const barcodeFileRef = useRef<HTMLInputElement>(null);

  function update<K extends keyof OfferFormValues>(key: K, value: OfferFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
  }

  // Poängkostnaden sätts alltid automatiskt utifrån rabattvärdet i kronor
  // – företaget väljer aldrig poäng själva, se src/lib/points.ts. Sätts
  // direkt där discountValueKr skrivs (inte via en effekt), så fältet
  // alltid är i synk utan en extra render.
  function updateDiscountValueKr(discountValueKr: number) {
    setValues((v) => ({ ...v, discountValueKr, pointsCost: calcPointsCost(discountValueKr) }));
  }

  async function handleGenerateSuggestions() {
    setLoadingSuggestions(true);
    setSuggestionsError(null);
    try {
      const res = await fetch("/api/ai/suggestions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, companyName, exclude: shownTitles }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Kunde inte generera förslag.");
      const result = data.suggestions as OfferSuggestion[];
      setSuggestions(result);
      setShownTitles((prev) => [...prev, ...result.map((s) => s.title)]);
    } catch (err) {
      setSuggestionsError(
        err instanceof Error ? err.message : "Kunde inte generera förslag. Försök igen."
      );
    } finally {
      setLoadingSuggestions(false);
    }
  }

  function applySuggestion(s: OfferSuggestion) {
    setValues((v) => ({
      ...v,
      title: s.title,
      description: s.description,
      discountType: s.discountType,
      discountValue: s.discountValue,
      discountValueKr: s.discountValueKr,
      pointsCost: calcPointsCost(s.discountValueKr),
    }));
    setSuggestions(null);
  }

  async function handleImprove() {
    setImproving(true);
    setImproveError(null);
    try {
      const res = await fetch("/api/ai/improve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: values.title, description: values.description, category }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Kunde inte förbättra texten.");
      setValues((v) => ({ ...v, title: data.title, description: data.description }));
    } catch (err) {
      setImproveError(
        err instanceof Error ? err.message : "Kunde inte förbättra texten. Försök igen."
      );
    } finally {
      setImproving(false);
    }
  }

  async function handleImageUpload(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      update("imageDataUrl", reader.result as string);
      update("imageOptimized", false);
      setOptimizingImage(true);
      await wait(1100);
      setOptimizingImage(false);
      update("imageOptimized", true);
    };
    reader.readAsDataURL(file);
  }

  function handleBarcodeUpload(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      update("barcodeDataUrl", reader.result as string);
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
      <div className="flex flex-col gap-6">
        {/* Paketförhandsgranskning */}
        <div className="rounded-2xl border border-[var(--color-brand-border)] bg-white p-5">
          <p className="text-sm font-extrabold text-[var(--color-brand-ink)]">
            Förhandsgranska som
          </p>
          <p className="mt-0.5 text-xs font-medium text-[var(--color-brand-muted)]">
            Se skillnaden direkt i mobilen till höger. Paketet väljer och
            betalar ni för när erbjudandet publiceras.
          </p>
          <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
            {TIER_OPTIONS.map((t) => {
              const active = previewTier === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPreviewTier(t.id)}
                  className={`flex items-start gap-2.5 rounded-xl border-2 p-3.5 text-left transition ${
                    active
                      ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-secondary)]/60"
                      : "border-[var(--color-brand-border)] hover:border-[var(--color-brand-primary)]/40"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                      active
                        ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-primary)]"
                        : "border-[var(--color-brand-border)]"
                    }`}
                  >
                    {active && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                  </span>
                  <div>
                    <span className="flex items-center gap-1.5 text-[13px] font-extrabold text-[var(--color-brand-ink)]">
                      {t.id === "premium" && <Crown className="h-3.5 w-3.5 text-[var(--color-brand-primary)]" />}
                      {t.label}
                    </span>
                    <span className="mt-0.5 block text-[11px] font-medium leading-relaxed text-[var(--color-brand-muted)]">
                      {t.tagline}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* AI-förslag */}
        <div className="rounded-2xl border border-[var(--color-brand-border)] bg-[var(--color-brand-secondary)]/50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[var(--color-brand-primary)]">
                <Sparkles className="h-4.5 w-4.5" />
              </span>
              <div>
                <p className="text-sm font-extrabold text-[var(--color-brand-ink)]">
                  Låt AI föreslå ett erbjudande
                </p>
                <p className="text-xs font-medium text-[var(--color-brand-muted)]">
                  Baserat på er kategori och liknande företag
                </p>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={handleGenerateSuggestions}
              disabled={loadingSuggestions}
              icon={
                loadingSuggestions ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4" />
                )
              }
            >
              {loadingSuggestions
                ? "Genererar..."
                : suggestions || shownTitles.length > 0
                  ? "Generera nya förslag"
                  : "Generera förslag"}
            </Button>
          </div>

          {suggestionsError && (
            <p className="mt-3 text-xs font-bold text-[#c0392b]">{suggestionsError}</p>
          )}

          {suggestions && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {suggestions.map((s) => (
                <button
                  key={s.title}
                  onClick={() => applySuggestion(s)}
                  className="rounded-xl border border-[var(--color-brand-border)] bg-white p-4 text-left transition hover:border-[var(--color-brand-primary)] hover:shadow-sm"
                >
                  <p className="text-sm font-extrabold text-[var(--color-brand-ink)]">
                    {s.title}
                  </p>
                  <p className="mt-1 text-xs font-medium leading-relaxed text-[var(--color-brand-muted)]">
                    {s.description}
                  </p>
                  <span className="mt-2 inline-block text-xs font-extrabold text-[var(--color-brand-primary)]">
                    Använd förslag →
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <Field
          label="Titel"
          required
          hint="Kort och tydligt, t.ex. '20% rabatt på hela köpet'"
        >
          <div className="flex gap-2">
            <Input
              value={values.title}
              onChange={(e) => update("title", e.target.value)}
              placeholder="T.ex. 20% rabatt på hela köpet"
            />
            <button
              type="button"
              onClick={handleImprove}
              disabled={improving}
              title="Förbättra text med AI"
              className="flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--color-brand-border)] px-3 text-xs font-extrabold text-[var(--color-brand-primary)] transition hover:bg-[var(--color-brand-secondary)] disabled:opacity-60"
            >
              {improving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">AI</span>
            </button>
          </div>
          {improveError && (
            <span className="mt-1.5 block text-xs font-bold text-[#c0392b]">{improveError}</span>
          )}
        </Field>

        <Field label="Beskrivning" required>
          <Textarea
            value={values.description}
            onChange={(e) => update("description", e.target.value)}
            placeholder="Vad ingår i erbjudandet, och hur löser man in det?"
          />
        </Field>

        <div className="flex items-start gap-2.5 rounded-xl bg-[var(--color-brand-secondary)]/50 p-4 text-xs font-semibold text-[var(--color-brand-ink)]">
          <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-primary)]" />
          <span>
            Ju mer attraktivt erbjudandet är, desto fler resenärer löser in det och
            hittar till er – ett generösare rabattvärde ger er alltså fler nya kunder.
          </span>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Typ av rabatt" required hint="Klicka för att ändra vilken typ av rabatt det är">
            <div className="flex flex-wrap gap-2">
              {DISCOUNT_TYPE_OPTIONS.map((opt) => {
                const active = values.discountType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => update("discountType", opt.id)}
                    className={`rounded-xl border-2 px-3.5 py-2.5 text-sm font-extrabold transition ${
                      active
                        ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-secondary)]/60 text-[var(--color-brand-primary)]"
                        : "border-[var(--color-brand-border)] text-[var(--color-brand-ink)] hover:border-[var(--color-brand-primary)]/40"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </Field>
          <Field label="Rabattvärde i appen" required>
            <Input
              value={values.discountValue}
              onChange={(e) => update("discountValue", e.target.value)}
              placeholder={
                values.discountType === "procent"
                  ? "T.ex. 20%"
                  : values.discountType === "belopp"
                  ? "T.ex. 100 kr"
                  : "T.ex. 1 gratis fika"
              }
            />
          </Field>
        </div>

        <Field
          label="Rabattvärde i kronor"
          required
          hint="Avgör automatiskt hur många poäng resenären betalar för att lösa in erbjudandet – visas inte i appen."
        >
          <Input
            type="number"
            min={0}
            value={values.discountValueKr}
            onChange={(e) => updateDiscountValueKr(Number(e.target.value))}
            placeholder="T.ex. 35"
            className="max-w-[200px]"
          />
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Giltigt till" hint="Lämna tomt för löpande erbjudande">
            <Input
              type="date"
              value={values.validTo}
              onChange={(e) => update("validTo", e.target.value)}
            />
          </Field>
          <Field label="Begränsning">
            <label className="flex items-start gap-2.5 rounded-xl border border-[var(--color-brand-border)] p-3.5 text-xs font-semibold text-[var(--color-brand-ink)]">
              <input
                type="checkbox"
                checked={values.limitedToOnePerUser}
                onChange={(e) => update("limitedToOnePerUser", e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--color-brand-border)] text-[var(--color-brand-primary)] focus:ring-[var(--color-brand-primary)]"
              />
              <span>
                Får bara användas en gång per resenär
              </span>
            </label>
          </Field>
        </div>

        <Field label="Villkor" hint="Valfritt, t.ex. begränsningar eller undantag">
          <Textarea
            value={values.terms}
            onChange={(e) => update("terms", e.target.value)}
            placeholder="T.ex. gäller ej redan nedsatta varor"
          />
        </Field>

        <Field label="Bild">
          <div className="flex items-start gap-4">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-[var(--color-brand-border)] bg-[var(--color-brand-secondary)]/50 text-xl"
            >
              {values.imageDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={values.imageDataUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <ImagePlus className="h-5 w-5 text-[var(--color-brand-muted)]" />
              )}
            </button>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="text-left text-sm font-extrabold text-[var(--color-brand-primary)]"
              >
                {values.imageDataUrl ? "Byt bild" : "Ladda upp bild"}
              </button>
              <div className="flex flex-wrap gap-1.5">
                {EMOJI_OPTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      update("imageEmoji", emoji);
                      update("imageDataUrl", undefined);
                    }}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg border text-base transition ${
                      values.imageEmoji === emoji && !values.imageDataUrl
                        ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-secondary)]"
                        : "border-[var(--color-brand-border)] hover:border-[var(--color-brand-primary)]"
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              {values.imageDataUrl && (
                <span className="flex items-center gap-1.5 text-xs font-bold">
                  {optimizingImage ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--color-brand-primary)]" />
                      <span className="text-[var(--color-brand-muted)]">
                        AI anpassar bilden till rätt format...
                      </span>
                    </>
                  ) : values.imageOptimized ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--color-brand-primary)]" />
                      <span className="text-[var(--color-brand-primary)]">
                        Optimerad för appen (1080×720)
                      </span>
                    </>
                  ) : null}
                </span>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleImageUpload(e.target.files?.[0])}
            />
          </div>
        </Field>

        <div>
          <span className="mb-1.5 flex items-baseline gap-1 text-sm font-bold text-[var(--color-brand-ink)]">
            Hur löses erbjudandet in?
            <span className="text-[var(--color-brand-primary)]">*</span>
          </span>
          <span className="mb-3 block text-xs font-medium text-[var(--color-brand-muted)]">
            Avgör hur resenären visar upp erbjudandet för er i kassan
          </span>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {REDEMPTION_METHOD_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = values.redemptionMethod === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update("redemptionMethod", opt.id)}
                  className={`flex flex-col items-start gap-1.5 rounded-xl border-2 p-3.5 text-left transition ${
                    active
                      ? "border-[var(--color-brand-primary)] bg-[var(--color-brand-secondary)]/60"
                      : "border-[var(--color-brand-border)] hover:border-[var(--color-brand-primary)]/40"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                      active
                        ? "bg-white text-[var(--color-brand-primary)]"
                        : "bg-[var(--color-brand-secondary)] text-[var(--color-brand-muted)]"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="text-[13px] font-extrabold text-[var(--color-brand-ink)]">
                    {opt.label}
                  </span>
                  <span className="text-[11px] font-medium leading-relaxed text-[var(--color-brand-muted)]">
                    {opt.tagline}
                  </span>
                </button>
              );
            })}
          </div>

          {values.redemptionMethod === "streckkod" && (
            <div className="mt-4 flex items-start gap-4 rounded-xl border border-dashed border-[var(--color-brand-border)] bg-[var(--color-brand-secondary)]/30 p-4">
              <button
                type="button"
                onClick={() => barcodeFileRef.current?.click()}
                className="relative flex h-16 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-[var(--color-brand-border)] bg-white"
              >
                {values.barcodeDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={values.barcodeDataUrl}
                    alt=""
                    className="h-full w-full object-contain p-1"
                  />
                ) : (
                  <Barcode className="h-6 w-6 text-[var(--color-brand-muted)]" />
                )}
              </button>
              <div className="flex flex-col items-start gap-1.5">
                <button
                  type="button"
                  onClick={() => barcodeFileRef.current?.click()}
                  className="text-left text-sm font-extrabold text-[var(--color-brand-primary)]"
                >
                  {values.barcodeDataUrl ? "Byt streckkod" : "Ladda upp streckkod"}
                </button>
                <p className="text-xs font-medium text-[var(--color-brand-muted)]">
                  En bild av streckkoden ni redan använder i kassasystemet.
                </p>
                {values.barcodeDataUrl && (
                  <button
                    type="button"
                    onClick={() => update("barcodeDataUrl", undefined)}
                    className="flex items-center gap-1 text-xs font-bold text-[#c0392b]"
                  >
                    <X className="h-3 w-3" /> Ta bort
                  </button>
                )}
              </div>
              <input
                ref={barcodeFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleBarcodeUpload(e.target.files?.[0])}
              />
            </div>
          )}

          {values.redemptionMethod === "rabattkod" && (
            <div className="mt-4 grid gap-4 rounded-xl border border-dashed border-[var(--color-brand-border)] bg-[var(--color-brand-secondary)]/30 p-4 sm:grid-cols-2">
              <Field
                label="Webbadress"
                required
                hint="Dit resenären skickas för att lösa in koden"
              >
                <Input
                  value={values.redirectUrl ?? ""}
                  onChange={(e) => update("redirectUrl", e.target.value)}
                  placeholder="https://er-webbplats.se/rabatt"
                />
              </Field>
              <Field
                label="Rabattkod"
                required
                hint="Ange er egen kod, eller låt oss skapa en åt er"
              >
                <div className="flex gap-2">
                  <Input
                    value={values.discountCode ?? ""}
                    onChange={(e) => update("discountCode", e.target.value.toUpperCase())}
                    placeholder="T.ex. COLLAKTIV20"
                  />
                  <button
                    type="button"
                    onClick={() => update("discountCode", generateDiscountCode())}
                    title="Generera en kod åt oss"
                    className="flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--color-brand-border)] px-3 text-xs font-extrabold text-[var(--color-brand-primary)] transition hover:bg-[var(--color-brand-secondary)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Generera</span>
                  </button>
                </div>
              </Field>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--color-brand-border)] pt-6">
          <Badge variant="outline">Sparas automatiskt som utkast</Badge>
          <Button
            onClick={() => onSave(values)}
            disabled={saving || !values.title || !values.description || !values.discountValue.trim()}
            icon={saving ? <Loader2 className="h-4 w-4 animate-spin" /> : undefined}
          >
            {saveLabel}
          </Button>
        </div>
      </div>

      <div className="hidden lg:block">
        <OfferPreviewPhone
          companyName={companyName}
          category={category}
          title={values.title}
          description={values.description}
          discountType={values.discountType}
          discountValue={values.discountValue}
          pointsCost={values.pointsCost}
          emoji={values.imageEmoji}
          imageDataUrl={values.imageDataUrl}
          tier={previewTier}
        />
      </div>
    </div>
  );
}
