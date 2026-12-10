import Image from 'next/image';
import Blob from '@/components/Blob';
import RLButton from '@/components/RLButton';
import { HandDrawnUnderline } from '@/components/VisualPrimitives';
import teamPortraits from './team-portraits.png';

export const metadata = {
  title: 'About Us | Apato',
  description: 'Why we built Apato and the people behind it.',
};

const TEAM = [
  {
    key: 'yuki',
    name: 'Yuki',
    role: 'Space, cities & product',
    body: 'Yuki works across architecture, urban design, spatial research, and product. She thinks about how a home, its neighborhood, and someone’s daily life fit together.',
    links: [
      { label: 'Website', href: 'https://www.yuchunzhang.space/' },
      { label: '@yuki_yuchun', href: 'https://www.instagram.com/yuki_yuchun/' },
    ],
  },
  {
    key: 'aidan',
    name: 'Aidan',
    role: 'Product & engineering',
    body: 'Aidan builds the product and the systems behind it, turning a messy pile of listing facts into something renters can actually use.',
    links: [
      { label: 'Website', placeholder: true },
      { label: 'Social', placeholder: true },
    ],
  },
];

const JOURNEY = [
  {
    number: '01',
    title: 'We listened',
    body: 'We talked with young renters about their first apartments and the parts nobody really prepares you for.',
  },
  {
    number: '02',
    title: 'We followed the problem',
    body: 'We explored hidden costs, lease guidance, listing trust, and neighborhood context. One pattern kept showing up: plenty of information, not much clarity.',
  },
  {
    number: '03',
    title: 'We narrowed the question',
    body: 'Instead of helping people find even more listings, we focused on the moment they have a few real options and need to make the call.',
  },
  {
    number: '04',
    title: 'We built Apato',
    body: 'Bring the places you found, tell Rae what matters, and see the tradeoffs together.',
  },
];

function ProfileLinks({ links }) {
  return (
    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm font-bold">
      {links.map((link) => (
        link.placeholder ? (
          <span key={link.label} className="text-ink/38" aria-label={`${link.label} coming soon`}>
            {link.label} <span className="font-normal">· coming soon</span>
          </span>
        ) : (
          <a
            key={link.label}
            href={link.href}
            target="_blank"
            rel="noreferrer"
            className="inline-block py-1 text-signal underline decoration-2 underline-offset-4 transition-colors hover:text-ink"
          >
            {link.label} ↗
          </a>
        )
      ))}
    </div>
  );
}

function SampleDecisionCard() {
  const rows = [
    ['A', 'Lowest monthly cost', 'bg-coral'],
    ['B', 'Shortest commute', 'bg-emerald-500'],
    ['C', 'Best everyday vibe', 'bg-amber-500'],
  ];
  return (
    <div className="rotate-[1deg] rounded-[2rem] border-2 border-ink bg-cream-raised p-5 shadow-[var(--shadow-sticker)] sm:p-7">
      <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-ink/45">Three good options. One actual decision.</p>
      <div className="my-5 space-y-3">
        {rows.map(([letter, text, color]) => (
          <div key={letter} className="flex items-center gap-3 rounded-2xl border-2 border-ink/15 bg-cream px-3 py-3">
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-ink text-xs font-extrabold text-white ${color}`}>{letter}</span>
            <span className="font-display font-extrabold">{text}</span>
          </div>
        ))}
      </div>
      <p className="text-sm leading-relaxed text-ink/65">A good choice is the one whose tradeoffs feel right for you.</p>
    </div>
  );
}

export default function AboutPage() {
  return (
    <main className="w-full max-w-[100vw] overflow-x-hidden">
      <section className="relative px-6 py-16 md:py-24">
        <Blob top="8%" left="92%" color="iris" size={390} opacity={0.55} />
        <div className="relative mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-12 lg:grid-cols-[1fr_0.8fr]">
          <div className="min-w-0">
            <p className="mb-4 text-sm font-extrabold uppercase tracking-[0.18em] text-signal">About Apato</p>
            <h1 className="mb-6 max-w-3xl font-display text-[2.35rem] font-extrabold leading-[1.08] sm:text-5xl md:text-6xl">
              Because finding apartments is easy. <HandDrawnUnderline variant={1}>Choosing one isn&rsquo;t.</HandDrawnUnderline>
            </h1>
            <p className="mb-8 max-w-2xl text-lg font-semibold leading-relaxed">
              We bring your listings, their locations, and the things that matter in your real life into one honest comparison—including what we know, what we don&rsquo;t, and the tradeoffs between them.
            </p>
            <div className="flex flex-col items-start gap-3 sm:flex-row">
              <RLButton href="/compare/sample" size="lg">See a sample →</RLButton>
              <RLButton href="/compare/new" variant="secondary" size="lg">Compare my listings</RLButton>
            </div>
          </div>
          <div className="min-w-0">
            <SampleDecisionCard />
          </div>
        </div>
      </section>

      <section className="border-y-2 border-ink bg-cream-raised px-6 py-16 md:py-20">
        <div className="mx-auto max-w-3xl">
          <p className="mb-3 text-sm font-extrabold uppercase tracking-[0.18em] text-coral">Why we built it</p>
          <h2 className="mb-6 font-display text-3xl font-extrabold md:text-5xl">We started by asking renters what made renting so hard.</h2>
          <div className="space-y-5 text-lg leading-relaxed text-ink/70">
            <p>We talked with young renters about their first apartments: surprise fees, confusing leases, unreliable listings, unfamiliar neighborhoods, and all the things they wished they had known sooner.</p>
            <p>But as we kept listening, something else stood out. Finding options wasn&rsquo;t always the hardest part. Choosing between them was.</p>
            <p>A cheaper place meant a longer commute. A better location meant less space. One roommate cared about safety, another about price. And the information needed to make that call was scattered across listing sites, maps, reviews, texts, and group chats.</p>
            <p className="font-semibold text-ink">The information was there. The clarity wasn&rsquo;t.</p>
            <p>So we stopped trying to build another place to search for apartments. We started building a better way to choose between the ones you already found.</p>
            <p className="font-semibold text-ink">That became Apato.</p>
          </div>
        </div>
      </section>

      <section className="px-6 py-16 md:py-24">
        <div className="mx-auto grid max-w-5xl grid-cols-1 gap-10 md:grid-cols-[0.7fr_1fr] md:gap-16">
          <div>
            <p className="mb-3 text-sm font-extrabold uppercase tracking-[0.18em] text-signal">How we got here</p>
            <h2 className="font-display text-3xl font-extrabold md:text-5xl">We didn&rsquo;t start with the answer.</h2>
          </div>
          <ol className="border-y-2 border-ink/15">
            {JOURNEY.map((step) => (
              <li key={step.number} className="grid grid-cols-[3rem_1fr] gap-3 border-b-2 border-ink/10 py-5 last:border-b-0">
                <span className="font-display text-sm font-extrabold text-signal">{step.number}</span>
                <div>
                  <h3 className="mb-1 font-display text-xl font-extrabold">{step.title}</h3>
                  <p className="leading-relaxed text-ink/65">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="mx-auto mt-12 max-w-5xl rounded-[2rem] bg-iris-soft px-6 py-7 sm:px-9">
          <p className="font-display text-2xl font-extrabold">Different people make different tradeoffs.</p>
          <p className="mt-2 max-w-3xl text-lg leading-relaxed text-ink/68">A good choice isn&rsquo;t the apartment that wins every category. It&rsquo;s the one whose tradeoffs make sense for your life.</p>
        </div>
      </section>

      <section className="relative border-t-2 border-ink bg-cream-raised px-6 py-16 md:py-24">
        <div className="mx-auto grid max-w-5xl grid-cols-1 gap-10 md:grid-cols-[0.75fr_1fr] md:items-start">
          <div>
            <p className="mb-3 text-sm font-extrabold uppercase tracking-[0.18em] text-signal">What Apato does</p>
            <h2 className="font-display text-3xl font-extrabold md:text-5xl">A clearer way to make the call.</h2>
          </div>
          <ol className="divide-y-2 divide-ink/12 border-y-2 border-ink/12">
            {[
              ['01', 'Bring the listings you already like.'],
              ['02', 'Tell Rae what matters in your real life.'],
              ['03', 'See the costs, commute, vibe, and tradeoffs together.'],
            ].map(([number, text]) => (
              <li key={number} className="grid grid-cols-[3rem_1fr] gap-3 py-5">
                <span className="font-display text-lg font-extrabold text-signal">{number}</span>
                <span className="font-display text-xl font-extrabold">{text}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="mx-auto mt-9 max-w-2xl text-center text-base leading-relaxed text-ink/60">
          Rae puts the tradeoffs side by side, so the choice feels grounded in your real life.
        </p>
      </section>

      <section className="border-y-2 border-ink px-6 py-16 md:py-24">
        <div className="mx-auto max-w-6xl">
          <div className="mb-10 max-w-3xl">
            <p className="mb-3 text-sm font-extrabold uppercase tracking-[0.18em] text-coral">The people behind Apato</p>
            <h2 className="mb-4 font-display text-3xl font-extrabold md:text-5xl">A small team, shaped by renter conversations.</h2>
            <p className="text-lg leading-relaxed text-ink/65">Apato sits somewhere between homes, cities, product, and technology. Conveniently, so do we.</p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {TEAM.map((person) => (
              <article key={person.key} className="grid grid-cols-1 items-center gap-5 rounded-[2rem] border-2 border-ink bg-cream p-5 sm:grid-cols-[140px_1fr]">
                <div className="relative aspect-[3/4] w-full max-w-[180px] justify-self-center overflow-hidden sm:max-w-none">
                  <Image
                    src={teamPortraits}
                    alt={`${person.name} illustrated portrait`}
                    fill
                    sizes="140px"
                    draggable={false}
                    className="pointer-events-none select-none object-cover"
                    style={{
                      objectPosition: person.key === 'aidan' ? 'left center' : 'right 52%',
                      transform: person.key === 'aidan' ? 'scale(1.03) translate(2%, 2%)' : 'scale(1.09)',
                      transformOrigin: person.key === 'aidan' ? 'center' : 'right center',
                    }}
                  />
                </div>
                <div>
                  <h3 className="font-display text-2xl font-extrabold">{person.name}</h3>
                  <p className="mb-3 text-sm font-bold text-signal">{person.role}</p>
                  <p className="text-sm leading-relaxed text-ink/65">{person.body}</p>
                  <ProfileLinks links={person.links} />
                </div>
              </article>
            ))}
          </div>

          <p className="mx-auto mt-8 max-w-3xl rounded-2xl border-2 border-dashed border-ink/30 bg-white px-5 py-4 text-sm leading-relaxed text-ink/65">
            <strong className="text-ink">Guided by Emi.</strong> She brings an outside perspective, challenges our assumptions, and helps us stay focused on what is genuinely useful to renters.
          </p>
        </div>
      </section>

      <section className="relative px-6 py-20 text-center md:py-28">
        <Blob top="70%" left="9%" color="zest" size={320} opacity={0.45} />
        <div className="relative mx-auto max-w-3xl">
          <p className="mb-3 text-sm font-extrabold uppercase tracking-[0.18em] text-signal">We&rsquo;re still early</p>
          <h2 className="mb-5 font-display text-3xl font-extrabold md:text-5xl">We want more people in the conversation.</h2>
          <div className="mx-auto mb-8 max-w-2xl space-y-4 text-lg leading-relaxed text-ink/70">
            <p>Apato started with conversations about what makes choosing a rental so difficult. Since then, we&rsquo;ve been testing ideas, learning what actually helps, and changing course when something doesn&rsquo;t.</p>
            <p>Whether you&rsquo;re renting, building something in this space, interested in supporting the work, or simply have a perspective to share, we&rsquo;d love to hear from you.</p>
          </div>
          <RLButton href="/#newsletter" size="lg">Help shape Apato →</RLButton>
        </div>
      </section>
    </main>
  );
}
