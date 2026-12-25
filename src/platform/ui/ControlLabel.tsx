/** The name of a setting and its one-line explanation, as every control row writes them. */
export function ControlLabel({
    id,
    hintId,
    label,
    hint,
}: {
    id: string;
    hintId: string;
    label: string;
    hint?: string;
}) {
    return (
        <span className="flex min-w-0 flex-col gap-0.5 text-left">
            <span id={id} className="text-base font-semibold text-white">
                {label}
            </span>
            {hint && (
                <span id={hintId} className="text-sm leading-snug text-gray-400">
                    {hint}
                </span>
            )}
        </span>
    );
}
