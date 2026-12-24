// Short lineup labels and the back of a jersey must agree, including
// particles that belong to a family name. Never drop a single-word name.
export function familyName(name: string): string {
  const clean = name.trim().replace(/\s+/g, " ");
  return clean.match(/(?:^| )((?:(?:van|von|der|den|de|del|la|le|du|di|da|ten|ter|te|st\.) )*\S+)$/i)?.[1] ?? clean;
}
