import Rae from './Rae';

// Rae plus her speech bubble — the standard narration device used once per
// screen, top-left of the content column (DESIGN.md: "Rae (signature component)").
export default function RaeSays({ children, expression = 'default', className = '', wide = false }) {
  return (
    <div className={`flex items-start gap-3 ${className}`}>
      <Rae size={56} expression={expression} className="shrink-0 mt-1" />
      <div className={`relative bg-cream-raised border-2 border-ink rounded-2xl rounded-tl-sm px-4 py-2.5 shadow-[var(--shadow-sticker-sm)] ${wide ? 'max-w-none flex-1' : 'max-w-sm'}`}>
        <p className="text-sm font-medium leading-snug">{children}</p>
      </div>
    </div>
  );
}
