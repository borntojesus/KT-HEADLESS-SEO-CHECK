/**
 * JSON-LD rule table, mirrored from @kt/seo-kit (SB-DESIGN-SYSTEMS packages/seo-kit/src/rules.ts,
 * library at https://design-system.antonyuk.org/seo/). Keep both in step; verified date below.
 *
 * Paths: dotted (`offers.price`), arrays are walked (every element must have it),
 * `a|b` means either one. A value of 0 or false counts as present.
 */

export type Tier = "A" | "B" | "C";
/** active = rich result shown; limited = narrow cases; dead = no Google rich result; other = entity / other engines only. */
export type GoogleStatus = "active" | "limited" | "dead" | "other";

export interface TypeRule {
  /** Library entry slug (content/seo/<id>/entry.yaml). */
  id: string;
  /** schema.org @types the rule applies to (subtypes listed explicitly). */
  types: string[];
  tier: Tier;
  google: GoogleStatus;
  /** One line on what Google does with it in 2026. */
  status: string;
  docs?: string;
  required: string[];
  recommended: string[];
}

export const VERIFIED = "2026-12-07";
const G = "https://developers.google.com/search/docs/appearance/structured-data";

/** LocalBusiness subtypes we expect to meet; any other type ending in Business also matches. */
export const LOCAL_BUSINESS_TYPES = [
  "LocalBusiness", "Restaurant", "CafeOrCoffeeShop", "Store", "AutoRepair", "BeautySalon", "DaySpa", "HealthClub",
  "LegalService", "Attorney", "RealEstateAgent", "Hotel", "LodgingBusiness", "ProfessionalService", "HomeAndConstructionBusiness",
  "MedicalBusiness", "MedicalClinic", "Dentist", "Physician", "Hospital", "Pharmacy", "Optician", "VeterinaryCare",
];

export const TYPE_RULES: TypeRule[] = [
  {
    id: "organization", types: ["Organization", "Corporation", "NGO", "EducationalOrganization", "OnlineBusiness", "OnlineStore"],
    tier: "A", google: "active", status: "Knowledge panel, name and logo signals; no visual rich result.",
    docs: `${G}/organization`, required: ["name", "url"],
    recommended: ["logo", "sameAs", "contactPoint", "address", "legalName"],
  },
  {
    id: "website", types: ["WebSite"], tier: "A", google: "active",
    status: "Site name in results. The sitelinks search box (SearchAction) is gone since 2024-11.",
    docs: "https://developers.google.com/search/docs/appearance/site-names", required: ["name", "url"],
    recommended: ["alternateName", "publisher"],
  },
  {
    id: "breadcrumb", types: ["BreadcrumbList"], tier: "A", google: "active", status: "Breadcrumb trail on mobile and desktop.",
    docs: `${G}/breadcrumb`, required: ["itemListElement", "itemListElement.position", "itemListElement.name"],
    recommended: ["itemListElement.item"],
  },
  {
    id: "article", types: ["Article", "BlogPosting", "NewsArticle", "TechArticle"], tier: "A", google: "active",
    status: "Title, image and date in Top stories and Discover.", docs: `${G}/article`, required: ["headline"],
    recommended: ["image", "datePublished", "dateModified", "author", "publisher"],
  },
  {
    id: "product", types: ["Product", "ProductGroup"], tier: "A", google: "active",
    status: "Product snippet and merchant listing (price, availability, shipping, returns).",
    docs: `${G}/product`, required: ["name", "offers|review|aggregateRating"],
    recommended: ["image", "description", "sku", "brand", "offers.price", "offers.priceCurrency", "offers.availability", "offers.shippingDetails", "offers.hasMerchantReturnPolicy"],
  },
  {
    id: "review", types: ["Review"], tier: "A", google: "active",
    status: "Review snippet stars. No fake or undisclosed incentivized reviews (rule of 2026-07-24).",
    docs: `${G}/review-snippet`, required: ["itemReviewed", "reviewRating.ratingValue", "author"],
    recommended: ["datePublished", "reviewBody", "reviewRating.bestRating"],
  },
  {
    id: "local-business", types: LOCAL_BUSINESS_TYPES, tier: "A", google: "active",
    status: "Knowledge panel and Maps ties through the Business Profile; no standalone snippet.",
    docs: `${G}/local-business`, required: ["name", "address"],
    recommended: ["url", "telephone", "image", "geo", "openingHoursSpecification", "priceRange", "sameAs"],
  },
  {
    id: "medical-organization", types: ["MedicalOrganization"], tier: "B", google: "other",
    status: "No Google feature. Entity clarity only; use MedicalClinic, Dentist or Physician for a place with an address.",
    required: ["name"], recommended: ["url", "address", "telephone", "medicalSpecialty"],
  },
  {
    id: "service", types: ["Service", "FinancialProduct"], tier: "B", google: "other",
    status: "No Google rich result. Ties a service to its provider for entity understanding.",
    required: ["name", "provider"], recommended: ["serviceType", "areaServed", "url", "description"],
  },
  {
    id: "event", types: ["Event", "MusicEvent", "BusinessEvent", "EducationEvent", "SportsEvent", "Festival", "TheaterEvent"],
    tier: "A", google: "active", status: "Event experience in Search.", docs: `${G}/event`,
    required: ["name", "startDate", "location"],
    recommended: ["endDate", "eventStatus", "eventAttendanceMode", "image", "description", "offers", "organizer"],
  },
  {
    id: "software-app", types: ["SoftwareApplication", "MobileApplication", "WebApplication", "VideoGame"], tier: "A",
    google: "active", status: "App rich result; needs a rating or review.", docs: `${G}/software-app`,
    required: ["name", "offers.price", "aggregateRating|review"],
    recommended: ["applicationCategory", "operatingSystem", "offers.priceCurrency"],
  },
  {
    id: "video", types: ["VideoObject"], tier: "A", google: "active",
    status: "Video results, key moments, LIVE badge; `creator` added 2026-09-24.", docs: `${G}/video`,
    required: ["name", "thumbnailUrl", "uploadDate"],
    recommended: ["description", "contentUrl|embedUrl", "duration", "creator"],
  },
  {
    id: "job-posting", types: ["JobPosting"], tier: "A", google: "active", status: "Job search experience.",
    docs: `${G}/job-posting`,
    required: ["title", "description", "datePosted", "hiringOrganization", "jobLocation|applicantLocationRequirements"],
    recommended: ["validThrough", "employmentType", "baseSalary", "directApply", "identifier"],
  },
  {
    id: "recipe", types: ["Recipe"], tier: "A", google: "active", status: "Recipe rich result and carousel.",
    docs: `${G}/recipe`, required: ["name", "image"],
    recommended: ["author", "datePublished", "description", "totalTime", "recipeYield", "recipeIngredient", "recipeInstructions", "aggregateRating"],
  },
  {
    id: "qa-page", types: ["QAPage"], tier: "A", google: "active",
    status: "Q&A rich result for one question with user answers; properties extended 2026-03-24.", docs: `${G}/qapage`,
    required: ["mainEntity", "mainEntity.name", "mainEntity.answerCount", "mainEntity.acceptedAnswer|mainEntity.suggestedAnswer"],
    recommended: ["mainEntity.text", "mainEntity.author", "mainEntity.datePublished|mainEntity.dateCreated"],
  },
  {
    id: "discussion-forum", types: ["DiscussionForumPosting", "SocialMediaPosting"], tier: "A", google: "active",
    status: "Discussions and forums feature for user generated threads; properties extended 2026-03-24.",
    docs: `${G}/discussion-forum`, required: ["author", "datePublished", "text|image|video"],
    recommended: ["headline", "url", "comment", "interactionStatistic"],
  },
  {
    id: "profile-page", types: ["ProfilePage"], tier: "A", google: "active", status: "Creator profiles in Perspectives and forums.",
    docs: `${G}/profile-page`, required: ["mainEntity", "mainEntity.name"],
    recommended: ["dateCreated", "dateModified", "mainEntity.image", "mainEntity.sameAs", "mainEntity.description"],
  },
  {
    id: "item-list", types: ["ItemList"], tier: "A", google: "limited",
    status: "Carousel only when the items are a supported type (Course, Movie, Recipe, Restaurant).",
    docs: `${G}/carousel`, required: ["itemListElement", "itemListElement.position"], recommended: ["itemListElement.url|itemListElement.item"],
  },
  {
    id: "dataset", types: ["Dataset"], tier: "B", google: "other",
    status: "Used only by Dataset Search, not Google Search (clarified 2025-11).", docs: `${G}/dataset`,
    required: ["name", "description"], recommended: ["url", "creator", "license", "distribution", "temporalCoverage", "isAccessibleForFree"],
  },
  {
    id: "faq", types: ["FAQPage"], tier: "B", google: "dead",
    status: "No rich result since 2026-05-07 for any site. Entity and AI use only; never promise FAQ snippets.",
    required: ["mainEntity", "mainEntity.name", "mainEntity.acceptedAnswer"], recommended: [],
  },
];

/** Types the kit refuses to emit: no Google feature left and no entity value worth the bytes. */
export const TIER_C_TYPES: Record<string, string> = {
  HowTo: "HowTo rich results were removed in 2023; use plain HTML steps.",
  ClaimReview: "ClaimReview is being phased out (2025-06).",
  SpecialAnnouncement: "Special announcement was removed (2025-07-31).",
  Quiz: "Practice problem was removed (docs gone 2026-01-06).",
  Vehicle: "Vehicle listing was removed (2025-09).",
  Car: "Vehicle listing was removed (2025-09).",
  Occupation: "Estimated salary was removed (2025-09).",
};

export function ruleFor(type: string): TypeRule | undefined {
  const exact = TYPE_RULES.find((r) => r.types.includes(type));
  if (exact) return exact;
  if (/Business$/.test(type) && type !== "LocalBusiness") return TYPE_RULES.find((r) => r.id === "local-business");
  return undefined;
}

export const ruleById = (id: string) => TYPE_RULES.find((r) => r.id === id);
