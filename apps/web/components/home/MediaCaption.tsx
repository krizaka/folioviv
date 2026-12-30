/**
 * A caption that says the platform plainly (« Téléphone », « macOS », « Web »), then what the picture shows.
 * krizaka-internal#8032 decides whether @krizaka/ui takes it (`MediaPlayer` has a caption, but opens a lightbox and names no platform).
 */
export function MediaCaption({
  id,
  platform,
  children,
}: Readonly<{
  /** The recording's control is described by the platform's name. */ id?: string;
  platform: string;
  children: string;
}>) {
  return (
    <figcaption className="grid max-w-[64ch] content-start gap-1 text-body-sm text-fg-secondary">
      <span id={id} className="font-semibold text-fg">
        {platform}
      </span>
      <span className="text-pretty">{children}</span>
    </figcaption>
  );
}
