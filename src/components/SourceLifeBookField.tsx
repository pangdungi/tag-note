type Props = {
  checked: boolean
  disabled?: boolean
  inline?: boolean
  onChange: (next: boolean) => void
}

export function SourceLifeBookField({
  checked,
  disabled,
  inline = false,
  onChange,
}: Props) {
  const control = (
    <label className="source-life-book-check">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>인생책</span>
    </label>
  )
  if (inline) return control
  return <div className="composer-field source-life-book-field">{control}</div>
}
