// What the lead finder can look for, and how the open map directory tags it.
export const KINDS: Record<string, { label: string; tags: string[] }> = {
  mortgage: { label: "Mortgage and finance", tags: ['"office"~"^(mortgage|financial|financial_advisor)$"', '"office"]["name"~"mortgage|lending|home loan",i'] },
  estate: { label: "Real estate agents", tags: ['"office"="estate_agent"'] },
  insurance: { label: "Insurance agents", tags: ['"office"="insurance"'] },
  law: { label: "Law firms", tags: ['"office"="lawyer"'] },
  accounting: { label: "Accountants", tags: ['"office"~"^(accountant|tax_advisor)$"'] },
  dental: { label: "Dentists", tags: ['"amenity"="dentist"'] },
  clinic: { label: "Clinics and doctors", tags: ['"amenity"~"^(clinic|doctors)$"'] },
  vet: { label: "Vets", tags: ['"amenity"="veterinary"'] },
  beauty: { label: "Hair and beauty", tags: ['"shop"~"^(beauty|hairdresser)$"'] },
  gym: { label: "Gyms", tags: ['"leisure"="fitness_centre"'] },
  food: { label: "Restaurants", tags: ['"amenity"="restaurant"'] },
  hotel: { label: "Hotels", tags: ['"tourism"~"^(hotel|guest_house)$"'] },
  trades: { label: "Builders and trades", tags: ['"craft"~"^(builder|carpenter|electrician|plumber|roofer|painter|hvac|gardener)$"'] },
  auto: { label: "Car repair", tags: ['"shop"="car_repair"'] },
};

// Only places where a first business email is allowed without prior consent,
// given a real postal address and a working way to stop.
export const COUNTRIES: Record<string, string> = { us: "United States", ng: "Nigeria" };

/** Findings, worst first: points, what our team reads, what the business reads. */
export const FINDINGS: Record<string, { points: number; label: string; line: string }> = {
  dead: { points: 45, label: "Website does not open", line: "The website address listed for you online did not open when we tried it." },
  cert: { points: 40, label: "Security warning on opening", line: "Visitors see a security warning before your website opens, because its certificate is not valid." },
  hidden: { points: 35, label: "Hidden from Google", line: "Your homepage has a setting that tells Google not to show it in search results." },
  mobile: { points: 30, label: "Not set up for phones", line: "Your website is not set up for phones, so people have to pinch and zoom to read it." },
  insecure: { points: 30, label: "No secure connection", line: "Your website has no secure connection, so browsers can mark it as Not secure." },
  old: { points: 15, label: "Out-of-date year in the footer", line: "The copyright year on your homepage is several years old, which can make people wonder if you are still open." },
  title: { points: 12, label: "No proper page title", line: "Your homepage has no proper title. That is the headline people see in Google." },
  description: { points: 8, label: "No Google description", line: "Your homepage has no description for Google to show under your name." },
  details: { points: 8, label: "Google cannot read their business details", line: "Your homepage does not carry your address and opening hours in the format Google reads for local results." },
  share: { points: 8, label: "No picture when shared", line: "When someone shares your website on WhatsApp or Facebook, no picture is set to appear with it." },
};
/** Below this there is too little wrong to be worth an email. */
export const MIN_SCORE = 12;
