import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

export function DebouncedTitleSearch({
  value,
  onChange,
  placeholder = "Titel suchen",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="relative mb-4">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <DebouncedTextInput value={value} onChange={onChange} ariaLabel={placeholder} placeholder={placeholder} className="pl-9" />
    </div>
  );
}

export function DebouncedTextInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
  id,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  id?: string;
  className?: string;
}) {
  const [text, setText] = useState(value);

  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => onChange(text), 300);
    return () => clearTimeout(timer);
  }, [text, value, onChange]);

  return <Input id={id} aria-label={ariaLabel} placeholder={placeholder} value={text}
    onChange={(event) => setText(event.target.value)} className={className} />;
}
