import { MaskIcon } from "@/components/ui/mask-icon";

/** The round checkbox from the design (24 px, basil when checked). */
export function CheckCircle({
  checked,
  label,
  onChange,
  disabled,
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="-m-2.5 flex shrink-0 p-2.5"
    >
      <span
        className={`flex size-6 items-center justify-center rounded-full ${
          checked ? "bg-basil text-white" : "border-line border-2"
        }`}
      >
        {checked && <MaskIcon name="check" size={14} />}
      </span>
    </button>
  );
}
