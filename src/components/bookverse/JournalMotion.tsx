import * as Tabs from "@radix-ui/react-tabs";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { fast, reveal, spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

export function JournalTabs({ label, options, value, onChange, children, compact }: {
  label: string;
  options: ReadonlyArray<{ value: string; label: string; icon?: ReactNode }>;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  compact?: boolean;
}) {
  const id = useId();
  const reduced = useReducedMotion();
  return (
    <Tabs.Root value={value} onValueChange={onChange} className="min-w-0">
      <LayoutGroup id={id}>
        <Tabs.List aria-label={label} className={cn("journal-tablist", compact && "journal-tablist-compact")}>
          {options.map((tab) => (
            <Tabs.Trigger key={tab.value} value={tab.value} className="journal-tab">
              {tab.icon}{tab.label}
              {value === tab.value && <motion.span aria-hidden layoutId={reduced ? undefined : "selected"} className="journal-underline" transition={spring} />}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </LayoutGroup>
      {options.map((tab) => (
        <Tabs.Content value={tab.value} key={tab.value} className="journal-tab-content">
          {value === tab.value && (
            <motion.div initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={fast}>
              {children}
            </motion.div>
          )}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}

export function JournalDisclosure({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  return (
    <div className="journal-disclosure">
      <button type="button" className="journal-disclosure-trigger" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {label}
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={reduced ? { duration: 0 } : spring}>
          <ChevronDown aria-hidden size={14} />
        </motion.span>
      </button>
      <div id={id} inert={!open}>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : reveal} className="overflow-hidden">
              {children}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function AnimatedNumber({ value }: { value: number }) {
  const reduced = useReducedMotion();
  const number = useSpring(value, { stiffness: 190, damping: 30 });
  const formatted = useTransform(number, (latest) => Math.round(latest).toLocaleString());
  useEffect(() => {
    if (reduced) number.jump(value);
    else number.set(value);
  }, [number, reduced, value]);
  return <><span className="sr-only">{value.toLocaleString()}</span><motion.span aria-hidden>{formatted}</motion.span></>;
}
