import React from 'react';

/* Shared UI primitives - the app's reusable controls, styled with Tailwind
   utilities on the @theme tokens (see styles/tokens.css). Views compose these instead
   of re-assembling class strings; bespoke chart visuals keep their own CSS. */

const TRANSITION = 'transition-[background-color,color,border-color] duration-150';

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost';
};

export function Button({ variant = 'primary', className = '', type = 'button', ...rest }: ButtonProps) {
  const base = `inline-flex items-center justify-center gap-2 self-start rounded-sm px-5 py-2.5 text-sm font-bold min-h-11 cursor-pointer ${TRANSITION}`;
  const styles =
    variant === 'ghost'
      ? 'bg-transparent border border-solid border-ink-2 text-ink hover:border-signal hover:text-signal'
      : 'border border-solid border-ink bg-ink text-paper hover:border-signal hover:bg-signal';
  return <button type={type} className={`${base} ${styles} ${className}`.trim()} {...rest} />;
}

export function Chip({
  on = false,
  className = '',
  type = 'button',
  ...rest
}: ButtonProps & { on?: boolean }) {
  // Never put two same-group utilities on one element (bg-transparent + bg-ink):
  // stylesheet order, not class order, decides - so the state styles switch.
  const cls = [
    `rounded-sm border border-solid px-3.5 py-2 text-sm font-semibold min-h-11 cursor-pointer max-sm:px-2 max-sm:text-[13px] ${TRANSITION}`,
    on ? 'border-ink bg-ink text-paper' : 'border-rule bg-transparent text-ink hover:border-ink',
    className,
  ]
    .join(' ')
    .trim();
  return <button type={type} className={cls} aria-pressed={on} {...rest} />;
}

export function Tab({
  on = false,
  className = '',
  type = 'button',
  ...rest
}: ButtonProps & { on?: boolean }) {
  const cls = [
    `text-left px-0 py-2.5 min-h-11 text-base cursor-pointer border-0 bg-transparent max-sm:px-1.5 max-sm:text-sm max-sm:whitespace-nowrap ${TRANSITION}`,
    on
      ? 'text-ink font-extrabold underline decoration-signal decoration-2 underline-offset-8'
      : 'text-ink-2 font-semibold hover:text-ink',
    className,
  ]
    .join(' ')
    .trim();
  return <button type={type} className={cls} aria-pressed={on} {...rest} />;
}

export function Kicker({ children }: { children: React.ReactNode }) {
  return <p className="mb-3 text-[13px] font-bold text-signal">{children}</p>;
}

const RISE = 'animate-[tj-rise_.28s_ease-out_both]';

export function CardAside({ children }: { children: React.ReactNode }) {
  return <p className="m-0 text-[13px] font-semibold text-ink-2">{children}</p>;
}

export function Card({
  id,
  label,
  title,
  aside,
  animated = true,
  className = '',
  children,
  ...rest
}: {
  id?: string;
  label?: string;
  title?: React.ReactNode;
  aside?: React.ReactNode;
  animated?: boolean;
  className?: string;
  children: React.ReactNode;
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={['border-0 border-t-2 border-solid border-ink py-[18px]', animated ? RISE : '', className]
        .join(' ')
        .trim()}
      aria-labelledby={id}
      aria-label={label}
      {...rest}
    >
      {(title != null || aside != null) && (
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2.5">
          {title != null && (
            <h3 id={id} className="m-0 text-xl font-extrabold tracking-[-.015em]">
              {title}
            </h3>
          )}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

export function Section({
  id,
  title,
  aside,
  children,
}: {
  id: string;
  title: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`flex flex-col gap-3 py-[18px] border-0 border-t-2 border-solid border-ink ${RISE}`}
      aria-labelledby={id}
    >
      <div className="flex flex-wrap justify-between items-baseline gap-x-2.5">
        <h3 id={id} className="m-0 text-xl font-extrabold tracking-[-.015em]">
          {title}
        </h3>
        {aside != null && <p className="m-0 text-ink-2 text-[13px] font-semibold">{aside}</p>}
      </div>
      {children}
    </section>
  );
}

export function Checkbox({
  label,
  className = '',
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & { label: React.ReactNode }) {
  return (
    <label
      className={`flex items-center gap-[9px] text-sm font-bold min-h-8 cursor-pointer ${className}`.trim()}
    >
      <input type="checkbox" className="accent-signal w-[17px] h-[17px]" {...rest} />
      {label}
    </label>
  );
}

export function FileInput({
  inputRef,
  onFiles,
  accept = '.json,application/json',
  label,
}: {
  inputRef: React.RefObject<HTMLInputElement>;
  onFiles: (files: File[]) => void;
  accept?: string;
  label: string;
}) {
  return (
    <input
      ref={inputRef}
      type="file"
      multiple
      accept={accept}
      aria-label={label}
      // The button that opens it takes the focus.
      tabIndex={-1}
      className="absolute w-px h-px overflow-hidden [clip:rect(0_0_0_0)] whitespace-nowrap"
      onChange={(e) => {
        const files = e.target.files ? [...e.target.files] : [];
        if (files.length > 0) onFiles(files);
        e.target.value = '';
      }}
    />
  );
}
