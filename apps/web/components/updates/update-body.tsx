/** A note's text: paragraphs and numbered / bulleted steps, as written. */
export function UpdateBody({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-1.5 text-sm leading-relaxed text-foreground">
      {text.split("\n").map((line, i) =>
        line.trim() === "" ? (
          <div key={i} className="h-1" />
        ) : (
          <p key={i} className={/^\s*(\d+[.)]|[-•*])\s/.test(line) ? "pl-3" : undefined}>
            {line}
          </p>
        ),
      )}
    </div>
  );
}
