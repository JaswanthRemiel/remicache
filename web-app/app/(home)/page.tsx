import Link from 'next/link';
import { Tab, Tabs } from 'fumadocs-ui/components/tabs';
import { ArrowRight } from 'lucide-react';

// Every example pair and verdict below was produced by remicache 0.1.1 (createChecker() with
// defaults, temperature 0). Every number comes from the project README and results/ reports.

const gates = [
  {
    n: 'I',
    latin: 'Limen',
    name: 'Policy',
    body: 'Requests with no temperature or a non-zero one, cached answers that used tool calls, and never-cache routes are turned back first.',
  },
  {
    n: 'II',
    latin: 'Postes',
    name: 'Context',
    body: 'Same model, system prompt, tools, parameters and earlier turns, or there is no reuse.',
  },
  {
    n: 'III',
    latin: 'Ianua',
    name: 'Structure',
    body: 'Nine guards read the final message for what embeddings blur: numbers, units, negation, direction and more.',
  },
  {
    n: 'IV',
    latin: 'Sera',
    name: 'Verifier',
    body: 'Optional: a small local cross-encoder takes a second look. A bolt only locks. It can turn a reuse into a reject, never the reverse.',
  },
];

const stats = [
  { value: '0/194', label: 'wrong answers served on must-not-reuse test pairs (95% upper bound 1.5%)' },
  { value: '66.7%', label: 'true hits on reuse pairs. The pre-registered target was 80%: not reached.' },
  { value: '11.27 ms', label: 'p99 per check with the verifier on an Apple M5 (p50 0.17 ms)' },
  { value: '0', label: 'runtime dependencies in the remicache package' },
];

const guards = [
  { n: 'I', name: 'numbers', code: 'NUMBER_MISMATCH', a: 'Convert 5 USD to INR', b: 'Convert 50 USD to INR' },
  { n: 'II', name: 'units', code: 'UNIT_MISMATCH', a: 'run 5 km', b: 'run 5 miles' },
  { n: 'III', name: 'negation', code: 'NEGATION_MISMATCH', a: 'coffee with sugar', b: 'coffee without sugar' },
  {
    n: 'IV',
    name: 'quantifiers',
    code: 'QUANTIFIER_MISMATCH',
    a: 'hotels with at least 4 stars',
    b: 'hotels with at most 4 stars',
  },
  {
    n: 'V',
    name: 'comparatives',
    code: 'COMPARATIVE_MISMATCH',
    a: 'the best phone under 20k',
    b: 'the worst phone under 20k',
  },
  {
    n: 'VI',
    name: 'direction',
    code: 'DIRECTION_MISMATCH',
    a: 'flights from Mumbai to Goa',
    b: 'flights from Goa to Mumbai',
  },
  { n: 'VII', name: 'temporal', code: 'TEMPORAL_MISMATCH', a: 'weather in Pune tomorrow', b: 'weather in Pune today' },
  {
    n: 'VIII',
    name: 'targetFormat',
    code: 'TARGET_MISMATCH',
    a: 'translate this to French',
    b: 'translate this to Spanish',
  },
  { n: 'IX', name: 'entities', code: 'ENTITY_MISMATCH', a: 'Apple stock price', b: 'Amazon stock price' },
];

const trial = [
  { a: 'coffee with sugar', b: 'coffee without sugar', verdict: 'reject', why: 'NEGATION_MISMATCH' },
  { a: 'flights from Mumbai to Goa', b: 'flights from Goa to Mumbai', verdict: 'reject', why: 'DIRECTION_MISMATCH' },
  { a: 'What is the capital of France?', b: 'what is the capital of france', verdict: 'reuse', why: '' },
  { a: 'Convert 5 USD to INR', b: 'convert five usd into inr', verdict: 'reuse', why: '' },
];

const guardsOnly = `npm install remicache

import { createChecker } from 'remicache';

const checker = createChecker();
const req = (content: string) => ({
  messages: [{ role: 'user' as const, content }],
  model: 'gpt-4o-mini',
  params: { temperature: 0 },
});

// your cache found a near match: ask before reusing its answer
const decision = await checker.check({
  incoming: req('Convert 50 USD to INR'),
  cached: req('Convert 5 USD to INR'),
});
if (decision.verdict === 'reuse') {
  // serve the cached answer
}`;

const withVerifier = `npm install remicache remicache-verifier

import { createChecker } from 'remicache';
import { createCrossEncoderVerifier } from 'remicache-verifier';

// downloads the pinned 87.4 MB model on first use
const verifier = await createCrossEncoderVerifier();
const checker = createChecker({ preset: 'balanced', verifier });`;

const bench = `npx remicache-bench run --split dev --systems reference,reference+remicache --limit 40
npx remicache-bench report --split dev`;

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-[11px] tracking-[0.25em] text-fd-primary uppercase">{children}</p>;
}

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-sm bg-[var(--brand-ink)] p-5 font-mono text-[13px] leading-relaxed text-[#f7efe6]">
      <code>{children}</code>
    </pre>
  );
}

export default function HomePage() {
  return (
    <>
      {/* hero */}
      <section className="relative overflow-hidden bg-[var(--brand)] text-white">
        <div className="border-b border-white/20">
          <div className="mx-auto flex w-full max-w-6xl border-x border-white/20 text-sm">
            <Link
              href="/docs/benchmark/results"
              className="press flex items-center gap-3 px-5 py-3 hover:bg-white/10 sm:px-6 md:border-r md:border-white/20"
            >
              <span className="bg-white px-2 py-0.5 font-mono text-[11px] text-[var(--brand)]">v0.1</span>
              Pre-registered results, reported as found
            </Link>
            <span className="hidden items-center px-6 py-3 text-white/85 md:flex">
              Zero dependencies. Works inside any semantic cache.
            </span>
          </div>
        </div>
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 border-x border-white/20 px-5 py-16 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:py-24">
          <div>
            <p className="enter font-mono text-[11px] tracking-[0.25em] text-white/85 uppercase">
              IANVS / keeper of thresholds
            </p>
            <h1
              style={{ animationDelay: '90ms' }}
              className="enter mt-6 max-w-2xl font-display text-[2.6rem] leading-[0.98] tracking-tight sm:text-6xl lg:text-[4.25rem]"
            >
              Close enough is not the same question.
            </h1>
            <p style={{ animationDelay: '180ms' }} className="enter mt-6 max-w-lg text-base leading-relaxed text-white/90 sm:text-lg">
              The Romans put Janus at every doorway, one face looking back and one looking forward. RemiCache stands
              inside your semantic cache the same way: one face on the cached request, one on the new one. A near
              match goes through only when the cached answer still fits.
            </p>
            <div
              style={{ animationDelay: '270ms' }}
              className="enter mt-8 flex flex-col items-stretch font-mono text-sm sm:flex-row sm:items-center"
            >
              <Link
                href="/docs/quickstart"
                className="press inline-flex items-center justify-center gap-2 bg-white py-3 ps-5 pe-4 text-[var(--brand-ink)] transition-colors hover:bg-white/90"
              >
                Get started <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
              <code className="bg-[var(--brand-ink)] px-5 py-3 text-center text-white">npm install remicache</code>
            </div>
          </div>

          {/* the two faces */}
          <figure style={{ animationDelay: '360ms' }} className="enter halftone p-6 sm:p-8">
            <figcaption className="sr-only">
              The cached request "Convert 5 USD to INR" and the new request "Convert 50 USD to INR": RemiCache rejects
              reuse with NUMBER_MISMATCH, 50 vs 5.
            </figcaption>
            <div aria-hidden="true" className="font-mono text-sm">
              <div className="text-[11px] tracking-[0.2em] text-white/85 uppercase">← looks back: cached</div>
              <div className="mt-2 bg-[var(--brand-ink)]/80 px-4 py-3">
                Convert <span className="text-[#f0a050]">5</span> USD to INR
              </div>
              <div className="mt-6 text-right text-[11px] tracking-[0.2em] text-white/85 uppercase">
                looks forward: incoming →
              </div>
              <div className="mt-2 bg-[var(--brand-ink)]/80 px-4 py-3">
                Convert <span className="bg-[#f0a050] px-1 text-[var(--brand-ink)]">50</span> USD to INR
              </div>
              <div className="mt-6 border-t border-white/25 pt-4 leading-relaxed">
                <span className="text-white/85">verdict</span> reject
                <br />
                <span className="text-white/85">reason </span> NUMBER_MISMATCH, 50 vs 5
              </div>
            </div>
          </figure>
        </div>
      </section>

      <div className="mx-auto w-full max-w-6xl border-x border-fd-border">
        {/* problem */}
        <section className="px-6 pt-24 pb-6">
          <div className="grid items-end gap-8 lg:grid-cols-2">
            <h2 className="font-display text-4xl leading-[1.02] tracking-tight md:text-6xl">Every near match is a guess.</h2>
            <p className="text-lg leading-relaxed text-fd-muted-foreground">
              Semantic caches reuse an answer when a new prompt is close enough in embedding space. A digit, a
              &ldquo;without&rdquo; or a swapped city changes the answer and barely moves the embedding. Raising the
              threshold helps less than you&apos;d hope: on our test set, at roughly the same true hit rate, the
              threshold-only caches we tried served 46&ndash;64% of the must-not-reuse pairs from cache.
            </p>
          </div>
          <div className="halftone mt-14 px-4 py-10 sm:px-10 sm:py-14">
            <div className="mx-auto max-w-3xl overflow-hidden rounded-lg bg-[var(--brand-ink)] text-left text-[#f7efe6] shadow-[0_0_0_1px_rgb(255_255_255/0.1),0_12px_32px_-8px_rgb(0_0_0/0.45)]">
              <div className="flex items-center gap-2 border-b border-white/10 px-4 py-2.5">
                <span className="size-2.5 rounded-full bg-[#d9774f]" />
                <span className="size-2.5 rounded-full bg-[#f0a050]" />
                <span className="size-2.5 rounded-full bg-[#8a9a5b]" />
                <span className="ml-3 font-mono text-xs text-white/60">checker.check(&#123; cached, incoming &#125;)</span>
              </div>
              <table className="w-full font-mono text-[11px] sm:text-[13px]">
                <caption className="sr-only">Four request pairs and RemiCache&apos;s verdicts</caption>
                <thead className="text-white/60">
                  <tr>
                    <th scope="col" className="px-4 pt-4 pb-2 text-left font-normal">cached</th>
                    <th scope="col" className="px-4 pt-4 pb-2 text-left font-normal">incoming</th>
                    <th scope="col" className="px-4 pt-4 pb-2 text-left font-normal">verdict</th>
                  </tr>
                </thead>
                <tbody>
                  {trial.map((t) => (
                    <tr key={t.b} className="border-t border-white/10 align-top">
                      <td className="px-4 py-3">{t.a}</td>
                      <td className="px-4 py-3">{t.b}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {t.verdict === 'reuse' ? (
                          <span className="text-[#a9c47f]">✓ reuse</span>
                        ) : (
                          <span className="text-[#f0a050]">
                            ✗ reject
                            <br />
                            <span className="text-white/60">{t.why}</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="mt-4 text-sm text-fd-muted-foreground">
            The 46&ndash;64% comparison was chosen after the test results were seen, so it is exploratory.{' '}
            <Link href="/docs/benchmark/results#exploratory-comparison" className="underline hover:text-fd-foreground">
              See the table
            </Link>
            .
          </p>
        </section>

        {/* how it works */}
        <section className="px-6 py-24">
          <Eyebrow>How it works</Eyebrow>
          <h2 className="mt-4 max-w-2xl font-display text-4xl tracking-tight md:text-5xl">Three gates and a bolt.</h2>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-fd-muted-foreground">
            RemiCache is not a cache. Your cache still finds the near match; RemiCache decides whether the answer can be
            reused. Each stage can only reject, and a check that runs past its latency budget is rejected too.
          </p>
          <div className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {gates.map((g) => (
              <div key={g.n} className="halftone flex flex-col p-6">
                <div className="font-mono text-[11px] tracking-[0.2em] text-white/85 uppercase">
                  {g.n}. {g.latin}
                </div>
                <h3 className="mt-2 font-display text-3xl">{g.name}</h3>
                <p className="mt-3 text-sm leading-relaxed text-white/90">{g.body}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 text-sm">
            <Link href="/docs/concepts/how-it-works" className="inline-flex items-center gap-1.5 font-medium hover:underline">
              How a check runs <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </section>

        {/* benchmark */}
        <section className="px-6 py-24">
          <Eyebrow>Benchmark</Eyebrow>
          <h2 className="mt-4 font-display text-4xl tracking-tight md:text-5xl">Measured once. Reported as found.</h2>
          <div className="mt-14 grid grid-cols-1 gap-px overflow-hidden rounded-sm border border-fd-border bg-fd-border sm:grid-cols-2 lg:grid-cols-4">
            {stats.map((s) => (
              <div key={s.value} className="bg-fd-background p-7">
                <div className="font-display text-5xl tracking-tight text-fd-primary tabular-nums">{s.value}</div>
                <div className="mt-3 text-sm text-fd-muted-foreground">{s.label}</div>
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-col justify-between gap-3 text-sm text-fd-muted-foreground md:flex-row">
            <span>
              329 deliberately hard test pairs, <code>balanced</code> preset, pre-registered and run once. Hard cases,
              not production traffic.
            </span>
            <Link
              href="/docs/benchmark/results"
              className="inline-flex items-center gap-1.5 font-medium text-fd-foreground hover:underline"
            >
              Results, method and limitations <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>

      {/* guards */}
      <section className="border-y border-fd-border bg-fd-card/60">
        <div className="mx-auto w-full max-w-6xl border-x border-fd-border px-6 py-24">
          <Eyebrow>The guards</Eyebrow>
          <h2 className="mt-4 max-w-3xl font-display text-4xl tracking-tight md:text-5xl">
            Janus had two faces. RemiCache has nine guards.
          </h2>
          <div className="mt-14 grid gap-px overflow-hidden rounded-sm border border-fd-border bg-fd-border sm:grid-cols-2 lg:grid-cols-3">
            {guards.map((g) => (
              <div key={g.name} className="bg-fd-background p-6 transition-colors hover:bg-fd-card">
                <div className="font-mono text-[11px] tracking-[0.2em] text-fd-muted-foreground uppercase">
                  {g.n}. {g.name}
                </div>
                <div className="mt-3 font-mono text-sm text-fd-primary">{g.code}</div>
                <p className="mt-3 font-mono text-[13px] leading-relaxed text-fd-muted-foreground">
                  {g.a}
                  <br />
                  <span className="text-fd-foreground">{g.b}</span>
                </p>
              </div>
            ))}
          </div>
          <div className="mt-6 text-sm">
            <Link href="/docs/concepts/guards" className="inline-flex items-center gap-1.5 font-medium hover:underline">
              Every guard and reason code <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-6xl border-x border-fd-border">
        {/* begin */}
        <section className="grid items-center gap-12 px-6 py-24 lg:grid-cols-2 [&>*]:min-w-0">
          <div>
            <Eyebrow>Begin</Eyebrow>
            <h2 className="mt-4 font-display text-4xl tracking-tight md:text-5xl">Post a guard at the door.</h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-fd-muted-foreground">
              Install it, create a checker, and ask it before you reuse a cached answer. Add the verifier when you want
              a second look. Node 22 or later.
            </p>
          </div>
          <Tabs items={['Guards only', 'With verifier', 'Benchmark']}>
            <Tab value="Guards only">
              <Code>{guardsOnly}</Code>
            </Tab>
            <Tab value="With verifier">
              <Code>{withVerifier}</Code>
            </Tab>
            <Tab value="Benchmark">
              <Code>{bench}</Code>
            </Tab>
          </Tabs>
        </section>

        {/* closing */}
        <section className="px-6 pb-24">
          <div className="halftone flex flex-col items-start gap-6 p-10 md:flex-row md:items-center md:justify-between">
            <h2 className="font-display text-3xl tracking-tight md:text-4xl">Let only the right answers through.</h2>
            <Link
              href="/docs/quickstart"
              className="press inline-flex items-center gap-2 bg-white px-5 py-3 font-mono text-sm text-[var(--brand-ink)] hover:bg-white/90"
            >
              Read the quickstart <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
