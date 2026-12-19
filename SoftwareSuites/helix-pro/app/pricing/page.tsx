import { PLANS } from '@/lib/stripe/plans';

export default function PricingPage() {
  return (
    <main className="min-h-screen px-6 py-24">
      <div className="max-w-6xl mx-auto">
        <h1 className="font-display font-black text-4xl tracking-[3px] gradient-text text-center mb-4">
          Pricing
        </h1>
        <p className="text-center text-[#8a95b8] mb-4 italic">Illustrative prototype plans only.</p>
        <p className="text-center text-[#8a95b8] mb-16 max-w-2xl mx-auto">
          Amounts and features are unverified examples, not an offer, active service, or approved billing terms.
        </p>

        <div className="grid md:grid-cols-3 gap-6">
          {Object.entries(PLANS).map(([id, plan]) => (
            <div
              key={id}
              className={
                'p-8 rounded-lg border ' +
                (id === 'pro'
                  ? 'border-[#00ff9d] shadow-lg shadow-[#00ff9d]/20 bg-gradient-to-b from-[#0f2a20]/80 to-[#0a1a14]/60'
                  : 'border-[#1a3328] bg-[#0a1a14]/40')
              }
            >
              {id === 'pro' && (
                <div className="text-[10px] font-mono tracking-[2px] text-[#ffbb00] uppercase mb-2">
                  ★ Featured example
                </div>
              )}
              <div className="font-display font-bold text-2xl mb-2">{plan.name}</div>
              <div className="mb-6">
                <span className="font-display font-black text-4xl text-[#00ff9d]">
                  €{plan.price}
                </span>
                <span className="text-[#4a5478] ml-2">/ month</span>
              </div>
              <ul className="space-y-3 mb-8 text-sm text-[#8a95b8]">
                {plan.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <span className="text-[#00ff9d]">✓</span> {f}
                  </li>
                ))}
              </ul>
              <div
                className="block text-center py-3 rounded border border-[#2a5240] text-[#8a95b8] font-bold tracking-widest uppercase text-xs opacity-60 cursor-not-allowed"
                role="note"
                aria-disabled="true"
                title="Prototype preview only"
              >
                Preview only
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
