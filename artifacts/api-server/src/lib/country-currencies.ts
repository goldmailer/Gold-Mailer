export interface CountryCurrencyInfo {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
}

const COUNTRY_CURRENCIES: CountryCurrencyInfo[] = [
  // Featured / Major
  { countryCode: "US", countryName: "United States", currencyCode: "USD", currencySymbol: "$" },
  { countryCode: "GB", countryName: "United Kingdom", currencyCode: "GBP", currencySymbol: "£" },
  { countryCode: "CA", countryName: "Canada", currencyCode: "CAD", currencySymbol: "C$" },
  { countryCode: "AU", countryName: "Australia", currencyCode: "AUD", currencySymbol: "A$" },
  { countryCode: "NG", countryName: "Nigeria", currencyCode: "NGN", currencySymbol: "₦" },
  { countryCode: "GH", countryName: "Ghana", currencyCode: "GHS", currencySymbol: "₵" },
  { countryCode: "ZA", countryName: "South Africa", currencyCode: "ZAR", currencySymbol: "R" },
  { countryCode: "KE", countryName: "Kenya", currencyCode: "KES", currencySymbol: "KSh" },
  { countryCode: "CI", countryName: "Côte d'Ivoire", currencyCode: "XOF", currencySymbol: "CFA" },
  { countryCode: "EG", countryName: "Egypt", currencyCode: "EGP", currencySymbol: "E£" },
  { countryCode: "IN", countryName: "India", currencyCode: "INR", currencySymbol: "₹" },
  { countryCode: "AE", countryName: "United Arab Emirates", currencyCode: "AED", currencySymbol: "د.إ" },

  // Africa
  { countryCode: "DZ", countryName: "Algeria", currencyCode: "DZD", currencySymbol: "دج" },
  { countryCode: "AO", countryName: "Angola", currencyCode: "AOA", currencySymbol: "Kz" },
  { countryCode: "BJ", countryName: "Benin", currencyCode: "XOF", currencySymbol: "CFA" },
  { countryCode: "BW", countryName: "Botswana", currencyCode: "BWP", currencySymbol: "P" },
  { countryCode: "BF", countryName: "Burkina Faso", currencyCode: "XOF", currencySymbol: "CFA" },
  { countryCode: "BI", countryName: "Burundi", currencyCode: "BIF", currencySymbol: "Fr" },
  { countryCode: "CV", countryName: "Cabo Verde", currencyCode: "CVE", currencySymbol: "$" },
  { countryCode: "CM", countryName: "Cameroon", currencyCode: "XAF", currencySymbol: "FCFA" },
  { countryCode: "CF", countryName: "Central African Republic", currencyCode: "XAF", currencySymbol: "FCFA" },
  { countryCode: "TD", countryName: "Chad", currencyCode: "XAF", currencySymbol: "FCFA" },
  { countryCode: "KM", countryName: "Comoros", currencyCode: "KMF", currencySymbol: "Fr" },
  { countryCode: "CG", countryName: "Congo", currencyCode: "XAF", currencySymbol: "FCFA" },
  { countryCode: "CD", countryName: "Democratic Republic of the Congo", currencyCode: "CDF", currencySymbol: "Fr" },
  { countryCode: "DJ", countryName: "Djibouti", currencyCode: "DJF", currencySymbol: "Fr" },
  { countryCode: "GQ", countryName: "Equatorial Guinea", currencyCode: "XAF", currencySymbol: "FCFA" },
  { countryCode: "ER", countryName: "Eritrea", currencyCode: "ERN", currencySymbol: "Nfk" },
  { countryCode: "SZ", countryName: "Eswatini", currencyCode: "SZL", currencySymbol: "L" },
  { countryCode: "ET", countryName: "Ethiopia", currencyCode: "ETB", currencySymbol: "Br" },
  { countryCode: "GA", countryName: "Gabon", currencyCode: "XAF", currencySymbol: "FCFA" },
  { countryCode: "GM", countryName: "Gambia", currencyCode: "GMD", currencySymbol: "D" },
  { countryCode: "GN", countryName: "Guinea", currencyCode: "GNF", currencySymbol: "Fr" },
  { countryCode: "GW", countryName: "Guinea-Bissau", currencyCode: "XOF", currencySymbol: "CFA" },
  { countryCode: "LS", countryName: "Lesotho", currencyCode: "LSL", currencySymbol: "L" },
  { countryCode: "LR", countryName: "Liberia", currencyCode: "LRD", currencySymbol: "$" },
  { countryCode: "LY", countryName: "Libya", currencyCode: "LYD", currencySymbol: "LD" },
  { countryCode: "MG", countryName: "Madagascar", currencyCode: "MGA", currencySymbol: "Ar" },
  { countryCode: "MW", countryName: "Malawi", currencyCode: "MWK", currencySymbol: "MK" },
  { countryCode: "ML", countryName: "Mali", currencyCode: "XOF", currencySymbol: "CFA" },
  { countryCode: "MR", countryName: "Mauritania", currencyCode: "MRU", currencySymbol: "UM" },
  { countryCode: "MU", countryName: "Mauritius", currencyCode: "MUR", currencySymbol: "₨" },
  { countryCode: "MA", countryName: "Morocco", currencyCode: "MAD", currencySymbol: "د.م." },
  { countryCode: "MZ", countryName: "Mozambique", currencyCode: "MZN", currencySymbol: "MT" },
  { countryCode: "NA", countryName: "Namibia", currencyCode: "NAD", currencySymbol: "N$" },
  { countryCode: "NE", countryName: "Niger", currencyCode: "XOF", currencySymbol: "CFA" },
  { countryCode: "RW", countryName: "Rwanda", currencyCode: "RWF", currencySymbol: "Fr" },
  { countryCode: "ST", countryName: "Sao Tome and Principe", currencyCode: "STN", currencySymbol: "Db" },
  { countryCode: "SN", countryName: "Senegal", currencyCode: "XOF", currencySymbol: "CFA" },
  { countryCode: "SC", countryName: "Seychelles", currencyCode: "SCR", currencySymbol: "₨" },
  { countryCode: "SL", countryName: "Sierra Leone", currencyCode: "SLE", currencySymbol: "Le" },
  { countryCode: "SO", countryName: "Somalia", currencyCode: "SOS", currencySymbol: "Sh" },
  { countryCode: "SS", countryName: "South Sudan", currencyCode: "SSP", currencySymbol: "£" },
  { countryCode: "SD", countryName: "Sudan", currencyCode: "SDG", currencySymbol: "£" },
  { countryCode: "TZ", countryName: "Tanzania", currencyCode: "TZS", currencySymbol: "Sh" },
  { countryCode: "TG", countryName: "Togo", currencyCode: "XOF", currencySymbol: "CFA" },
  { countryCode: "TN", countryName: "Tunisia", currencyCode: "TND", currencySymbol: "DT" },
  { countryCode: "UG", countryName: "Uganda", currencyCode: "UGX", currencySymbol: "Sh" },
  { countryCode: "ZM", countryName: "Zambia", currencyCode: "ZMW", currencySymbol: "ZK" },
  { countryCode: "ZW", countryName: "Zimbabwe", currencyCode: "ZWG", currencySymbol: "ZWG" },

  // Asia
  { countryCode: "AF", countryName: "Afghanistan", currencyCode: "AFN", currencySymbol: "؋" },
  { countryCode: "AM", countryName: "Armenia", currencyCode: "AMD", currencySymbol: "֏" },
  { countryCode: "AZ", countryName: "Azerbaijan", currencyCode: "AZN", currencySymbol: "₼" },
  { countryCode: "BH", countryName: "Bahrain", currencyCode: "BHD", currencySymbol: "BD" },
  { countryCode: "BD", countryName: "Bangladesh", currencyCode: "BDT", currencySymbol: "৳" },
  { countryCode: "BT", countryName: "Bhutan", currencyCode: "BTN", currencySymbol: "Nu" },
  { countryCode: "BN", countryName: "Brunei", currencyCode: "BND", currencySymbol: "B$" },
  { countryCode: "KH", countryName: "Cambodia", currencyCode: "KHR", currencySymbol: "៛" },
  { countryCode: "CN", countryName: "China", currencyCode: "CNY", currencySymbol: "¥" },
  { countryCode: "CY", countryName: "Cyprus", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "GE", countryName: "Georgia", currencyCode: "GEL", currencySymbol: "₾" },
  { countryCode: "ID", countryName: "Indonesia", currencyCode: "IDR", currencySymbol: "Rp" },
  { countryCode: "IR", countryName: "Iran", currencyCode: "IRR", currencySymbol: "﷼" },
  { countryCode: "IQ", countryName: "Iraq", currencyCode: "IQD", currencySymbol: "ع.د" },
  { countryCode: "IL", countryName: "Israel", currencyCode: "ILS", currencySymbol: "₪" },
  { countryCode: "JP", countryName: "Japan", currencyCode: "JPY", currencySymbol: "¥" },
  { countryCode: "JO", countryName: "Jordan", currencyCode: "JOD", currencySymbol: "JD" },
  { countryCode: "KZ", countryName: "Kazakhstan", currencyCode: "KZT", currencySymbol: "₸" },
  { countryCode: "KW", countryName: "Kuwait", currencyCode: "KWD", currencySymbol: "KD" },
  { countryCode: "KG", countryName: "Kyrgyzstan", currencyCode: "KGS", currencySymbol: "с" },
  { countryCode: "LA", countryName: "Laos", currencyCode: "LAK", currencySymbol: "₭" },
  { countryCode: "LB", countryName: "Lebanon", currencyCode: "LBP", currencySymbol: "£" },
  { countryCode: "MY", countryName: "Malaysia", currencyCode: "MYR", currencySymbol: "RM" },
  { countryCode: "MV", countryName: "Maldives", currencyCode: "MVR", currencySymbol: "Rf" },
  { countryCode: "MN", countryName: "Mongolia", currencyCode: "MNT", currencySymbol: "₮" },
  { countryCode: "MM", countryName: "Myanmar", currencyCode: "MMK", currencySymbol: "K" },
  { countryCode: "NP", countryName: "Nepal", currencyCode: "NPR", currencySymbol: "₨" },
  { countryCode: "OM", countryName: "Oman", currencyCode: "OMR", currencySymbol: "﷼" },
  { countryCode: "PK", countryName: "Pakistan", currencyCode: "PKR", currencySymbol: "₨" },
  { countryCode: "PS", countryName: "Palestine", currencyCode: "ILS", currencySymbol: "₪" },
  { countryCode: "PH", countryName: "Philippines", currencyCode: "PHP", currencySymbol: "₱" },
  { countryCode: "QA", countryName: "Qatar", currencyCode: "QAR", currencySymbol: "﷼" },
  { countryCode: "SA", countryName: "Saudi Arabia", currencyCode: "SAR", currencySymbol: "﷼" },
  { countryCode: "SG", countryName: "Singapore", currencyCode: "SGD", currencySymbol: "S$" },
  { countryCode: "KR", countryName: "South Korea", currencyCode: "KRW", currencySymbol: "₩" },
  { countryCode: "LK", countryName: "Sri Lanka", currencyCode: "LKR", currencySymbol: "₨" },
  { countryCode: "SY", countryName: "Syria", currencyCode: "SYP", currencySymbol: "£" },
  { countryCode: "TJ", countryName: "Tajikistan", currencyCode: "TJS", currencySymbol: "SM" },
  { countryCode: "TH", countryName: "Thailand", currencyCode: "THB", currencySymbol: "฿" },
  { countryCode: "TR", countryName: "Turkey", currencyCode: "TRY", currencySymbol: "₺" },
  { countryCode: "TM", countryName: "Turkmenistan", currencyCode: "TMT", currencySymbol: "T" },
  { countryCode: "UZ", countryName: "Uzbekistan", currencyCode: "UZS", currencySymbol: "so'm" },
  { countryCode: "VN", countryName: "Vietnam", currencyCode: "VND", currencySymbol: "₫" },
  { countryCode: "YE", countryName: "Yemen", currencyCode: "YER", currencySymbol: "﷼" },

  // Europe
  { countryCode: "AL", countryName: "Albania", currencyCode: "ALL", currencySymbol: "L" },
  { countryCode: "AD", countryName: "Andorra", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "AT", countryName: "Austria", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "BY", countryName: "Belarus", currencyCode: "BYN", currencySymbol: "Br" },
  { countryCode: "BE", countryName: "Belgium", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "BA", countryName: "Bosnia and Herzegovina", currencyCode: "BAM", currencySymbol: "KM" },
  { countryCode: "BG", countryName: "Bulgaria", currencyCode: "BGN", currencySymbol: "лв" },
  { countryCode: "HR", countryName: "Croatia", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "CZ", countryName: "Czech Republic", currencyCode: "CZK", currencySymbol: "Kč" },
  { countryCode: "DK", countryName: "Denmark", currencyCode: "DKK", currencySymbol: "kr" },
  { countryCode: "EE", countryName: "Estonia", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "FI", countryName: "Finland", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "FR", countryName: "France", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "DE", countryName: "Germany", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "GR", countryName: "Greece", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "HU", countryName: "Hungary", currencyCode: "HUF", currencySymbol: "Ft" },
  { countryCode: "IS", countryName: "Iceland", currencyCode: "ISK", currencySymbol: "kr" },
  { countryCode: "IE", countryName: "Ireland", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "IT", countryName: "Italy", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "XK", countryName: "Kosovo", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "LV", countryName: "Latvia", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "LI", countryName: "Liechtenstein", currencyCode: "CHF", currencySymbol: "Fr" },
  { countryCode: "LT", countryName: "Lithuania", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "LU", countryName: "Luxembourg", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "MT", countryName: "Malta", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "MD", countryName: "Moldova", currencyCode: "MDL", currencySymbol: "L" },
  { countryCode: "MC", countryName: "Monaco", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "ME", countryName: "Montenegro", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "NL", countryName: "Netherlands", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "MK", countryName: "North Macedonia", currencyCode: "MKD", currencySymbol: "ден" },
  { countryCode: "NO", countryName: "Norway", currencyCode: "NOK", currencySymbol: "kr" },
  { countryCode: "PL", countryName: "Poland", currencyCode: "PLN", currencySymbol: "zł" },
  { countryCode: "PT", countryName: "Portugal", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "RO", countryName: "Romania", currencyCode: "RON", currencySymbol: "lei" },
  { countryCode: "RU", countryName: "Russia", currencyCode: "RUB", currencySymbol: "₽" },
  { countryCode: "SM", countryName: "San Marino", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "RS", countryName: "Serbia", currencyCode: "RSD", currencySymbol: "din" },
  { countryCode: "SK", countryName: "Slovakia", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "SI", countryName: "Slovenia", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "ES", countryName: "Spain", currencyCode: "EUR", currencySymbol: "€" },
  { countryCode: "SE", countryName: "Sweden", currencyCode: "SEK", currencySymbol: "kr" },
  { countryCode: "CH", countryName: "Switzerland", currencyCode: "CHF", currencySymbol: "Fr" },
  { countryCode: "UA", countryName: "Ukraine", currencyCode: "UAH", currencySymbol: "₴" },

  // Latin America & Caribbean
  { countryCode: "AG", countryName: "Antigua and Barbuda", currencyCode: "XCD", currencySymbol: "EC$" },
  { countryCode: "AR", countryName: "Argentina", currencyCode: "ARS", currencySymbol: "$" },
  { countryCode: "BS", countryName: "Bahamas", currencyCode: "BSD", currencySymbol: "$" },
  { countryCode: "BB", countryName: "Barbados", currencyCode: "BBD", currencySymbol: "Bds$" },
  { countryCode: "BZ", countryName: "Belize", currencyCode: "BZD", currencySymbol: "BZ$" },
  { countryCode: "BO", countryName: "Bolivia", currencyCode: "BOB", currencySymbol: "Bs." },
  { countryCode: "BR", countryName: "Brazil", currencyCode: "BRL", currencySymbol: "R$" },
  { countryCode: "CL", countryName: "Chile", currencyCode: "CLP", currencySymbol: "$" },
  { countryCode: "CO", countryName: "Colombia", currencyCode: "COP", currencySymbol: "$" },
  { countryCode: "CR", countryName: "Costa Rica", currencyCode: "CRC", currencySymbol: "₡" },
  { countryCode: "DO", countryName: "Dominican Republic", currencyCode: "DOP", currencySymbol: "RD$" },
  { countryCode: "EC", countryName: "Ecuador", currencyCode: "USD", currencySymbol: "$" },
  { countryCode: "SV", countryName: "El Salvador", currencyCode: "USD", currencySymbol: "$" },
  { countryCode: "GT", countryName: "Guatemala", currencyCode: "GTQ", currencySymbol: "Q" },
  { countryCode: "GY", countryName: "Guyana", currencyCode: "GYD", currencySymbol: "G$" },
  { countryCode: "HT", countryName: "Haiti", currencyCode: "HTG", currencySymbol: "G" },
  { countryCode: "HN", countryName: "Honduras", currencyCode: "HNL", currencySymbol: "L" },
  { countryCode: "JM", countryName: "Jamaica", currencyCode: "JMD", currencySymbol: "J$" },
  { countryCode: "MX", countryName: "Mexico", currencyCode: "MXN", currencySymbol: "MX$" },
  { countryCode: "NI", countryName: "Nicaragua", currencyCode: "NIO", currencySymbol: "C$" },
  { countryCode: "PA", countryName: "Panama", currencyCode: "PAB", currencySymbol: "B/." },
  { countryCode: "PY", countryName: "Paraguay", currencyCode: "PYG", currencySymbol: "₲" },
  { countryCode: "PE", countryName: "Peru", currencyCode: "PEN", currencySymbol: "S/." },
  { countryCode: "TT", countryName: "Trinidad and Tobago", currencyCode: "TTD", currencySymbol: "TT$" },
  { countryCode: "UY", countryName: "Uruguay", currencyCode: "UYU", currencySymbol: "$U" },

  // Oceania
  { countryCode: "FJ", countryName: "Fiji", currencyCode: "FJD", currencySymbol: "FJ$" },
  { countryCode: "NZ", countryName: "New Zealand", currencyCode: "NZD", currencySymbol: "NZ$" },
  { countryCode: "PG", countryName: "Papua New Guinea", currencyCode: "PGK", currencySymbol: "K" },
];

const BY_CODE = new Map<string, CountryCurrencyInfo>();
const BY_NAME = new Map<string, CountryCurrencyInfo>();

for (const item of COUNTRY_CURRENCIES) {
  BY_CODE.set(item.countryCode, item);
  BY_NAME.set(
    item.countryName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""),
    item,
  );
}
BY_NAME.set("ivory coast", BY_CODE.get("CI")!);
BY_NAME.set("uk", BY_CODE.get("GB")!);
BY_NAME.set("united states of america", BY_CODE.get("US")!);
BY_NAME.set("usa", BY_CODE.get("US")!);

export function getAllCountryCurrencies(): CountryCurrencyInfo[] {
  return COUNTRY_CURRENCIES.slice();
}

export function getCurrencyForCountry(country?: string | null): CountryCurrencyInfo {
  const raw = String(country || "").trim();
  if (!raw) {
    return BY_CODE.get("NG")!;
  }
  const upper = raw.toUpperCase();
  if (BY_CODE.has(upper)) {
    return BY_CODE.get(upper)!;
  }
  const normName = raw.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (BY_NAME.has(normName)) {
    return BY_NAME.get(normName)!;
  }
  return {
    countryCode: upper,
    countryName: raw,
    currencyCode: "USD",
    currencySymbol: "$",
  };
}

export function formatCurrencyValue(amount: number, symbol: string, currencyCode: string, rateVsUsd = 1): string {
  const val = Number(amount) || 0;
  const isWholeLike = rateVsUsd >= 100 || currencyCode === "NGN" || currencyCode === "JPY" || currencyCode === "XOF" || currencyCode === "XAF" || currencyCode === "KES";
  if (isWholeLike && val >= 10) {
    const rounded = Math.round(val * 100) % 100 === 0 ? Math.round(val) : Number(val.toFixed(2));
    return `${symbol}${rounded.toLocaleString("en-US")}`;
  }
  return `${symbol}${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
