export interface CountryDialInfo {
  code: string;       // ISO 2-letter
  name: string;       // Country name
  dialCode: string;   // e.g. "+234"
  flag: string;       // Emoji flag
  placeholder: string;
}

export const POPULAR_COUNTRY_CODES: CountryDialInfo[] = [
  { code: "NG", name: "Nigeria", dialCode: "+234", flag: "🇳🇬", placeholder: "0801 234 5678" },
  { code: "US", name: "United States", dialCode: "+1", flag: "🇺🇸", placeholder: "(555) 000-0000" },
  { code: "GB", name: "United Kingdom", dialCode: "+44", flag: "🇬🇧", placeholder: "7911 123456" },
  { code: "CA", name: "Canada", dialCode: "+1", flag: "🇨🇦", placeholder: "(555) 000-0000" },
  { code: "GH", name: "Ghana", dialCode: "+233", flag: "🇬🇭", placeholder: "024 123 4567" },
  { code: "KE", name: "Kenya", dialCode: "+254", flag: "🇰🇪", placeholder: "0712 345678" },
  { code: "ZA", name: "South Africa", dialCode: "+27", flag: "🇿🇦", placeholder: "071 123 4567" },
  { code: "IN", name: "India", dialCode: "+91", flag: "🇮🇳", placeholder: "98765 43210" },
  { code: "AU", name: "Australia", dialCode: "+61", flag: "🇦🇺", placeholder: "0412 345 678" },
  { code: "AE", name: "United Arab Emirates", dialCode: "+971", flag: "🇦🇪", placeholder: "050 123 4567" },
];

export const ALL_COUNTRY_DIAL_CODES: CountryDialInfo[] = [
  ...POPULAR_COUNTRY_CODES,
  { code: "DZ", name: "Algeria", dialCode: "+213", flag: "🇩🇿", placeholder: "0551 23 45 67" },
  { code: "AO", name: "Angola", dialCode: "+244", flag: "🇦🇴", placeholder: "923 456 789" },
  { code: "AR", name: "Argentina", dialCode: "+54", flag: "🇦🇷", placeholder: "11 1234-5678" },
  { code: "AT", name: "Austria", dialCode: "+43", flag: "🇦🇹", placeholder: "0664 123456" },
  { code: "BD", name: "Bangladesh", dialCode: "+880", flag: "🇧🇩", placeholder: "01712 345678" },
  { code: "BE", name: "Belgium", dialCode: "+32", flag: "🇧🇪", placeholder: "0470 12 34 56" },
  { code: "BJ", name: "Benin", dialCode: "+229", flag: "🇧🇯", placeholder: "97 12 34 56" },
  { code: "BW", name: "Botswana", dialCode: "+267", flag: "🇧🇼", placeholder: "71 234 567" },
  { code: "BR", name: "Brazil", dialCode: "+55", flag: "🇧🇷", placeholder: "(11) 91234-5678" },
  { code: "BF", name: "Burkina Faso", dialCode: "+226", flag: "🇧🇫", placeholder: "70 12 34 56" },
  { code: "CM", name: "Cameroon", dialCode: "+237", flag: "🇨🇲", placeholder: "6 12 34 56 78" },
  { code: "CL", name: "Chile", dialCode: "+56", flag: "🇨🇱", placeholder: "9 1234 5678" },
  { code: "CN", name: "China", dialCode: "+86", flag: "🇨🇳", placeholder: "138 0000 0000" },
  { code: "CO", name: "Colombia", dialCode: "+57", flag: "🇨🇴", placeholder: "300 123 4567" },
  { code: "CD", name: "Congo (DRC)", dialCode: "+243", flag: "🇨🇩", placeholder: "081 234 5678" },
  { code: "CI", name: "Côte d'Ivoire", dialCode: "+225", flag: "🇨🇮", placeholder: "07 12 34 56 78" },
  { code: "DK", name: "Denmark", dialCode: "+45", flag: "🇩🇰", placeholder: "20 12 34 56" },
  { code: "EG", name: "Egypt", dialCode: "+20", flag: "🇪🇬", placeholder: "010 1234 5678" },
  { code: "ET", name: "Ethiopia", dialCode: "+251", flag: "🇪🇹", placeholder: "091 123 4567" },
  { code: "FI", name: "Finland", dialCode: "+358", flag: "🇫🇮", placeholder: "040 1234567" },
  { code: "FR", name: "France", dialCode: "+33", flag: "🇫🇷", placeholder: "06 12 34 56 78" },
  { code: "GM", name: "Gambia", dialCode: "+220", flag: "🇬🇲", placeholder: "701 2345" },
  { code: "DE", name: "Germany", dialCode: "+49", flag: "🇩🇪", placeholder: "0151 23456789" },
  { code: "GR", name: "Greece", dialCode: "+30", flag: "🇬🇷", placeholder: "691 234 5678" },
  { code: "ID", name: "Indonesia", dialCode: "+62", flag: "🇮🇩", placeholder: "0812 3456 789" },
  { code: "IE", name: "Ireland", dialCode: "+353", flag: "🇮🇪", placeholder: "085 123 4567" },
  { code: "IL", name: "Israel", dialCode: "+972", flag: "🇮🇱", placeholder: "050 123 4567" },
  { code: "IT", name: "Italy", dialCode: "+39", flag: "🇮🇹", placeholder: "312 345 6789" },
  { code: "JM", name: "Jamaica", dialCode: "+1876", flag: "🇯🇲", placeholder: "(876) 123-4567" },
  { code: "JP", name: "Japan", dialCode: "+81", flag: "🇯🇵", placeholder: "090 1234 5678" },
  { code: "KW", name: "Kuwait", dialCode: "+965", flag: "🇰🇼", placeholder: "5123 4567" },
  { code: "LR", name: "Liberia", dialCode: "+231", flag: "🇱🇷", placeholder: "077 123 4567" },
  { code: "MY", name: "Malaysia", dialCode: "+60", flag: "🇲🇾", placeholder: "012 345 6789" },
  { code: "MW", name: "Malawi", dialCode: "+265", flag: "🇲🇼", placeholder: "088 123 4567" },
  { code: "MX", name: "Mexico", dialCode: "+52", flag: "🇲🇽", placeholder: "55 1234 5678" },
  { code: "MA", name: "Morocco", dialCode: "+212", flag: "🇲🇦", placeholder: "06 12 34 56 78" },
  { code: "MZ", name: "Mozambique", dialCode: "+258", flag: "🇲🇿", placeholder: "84 123 4567" },
  { code: "NA", name: "Namibia", dialCode: "+264", flag: "🇳🇦", placeholder: "081 123 4567" },
  { code: "NL", name: "Netherlands", dialCode: "+31", flag: "🇳🇱", placeholder: "06 12345678" },
  { code: "NZ", name: "New Zealand", dialCode: "+64", flag: "🇳🇿", placeholder: "021 123 4567" },
  { code: "NE", name: "Niger", dialCode: "+227", flag: "🇳🇪", placeholder: "90 12 34 56" },
  { code: "NO", name: "Norway", dialCode: "+47", flag: "🇳🇴", placeholder: "412 34 567" },
  { code: "PK", name: "Pakistan", dialCode: "+92", flag: "🇵🇰", placeholder: "0300 1234567" },
  { code: "PH", name: "Philippines", dialCode: "+63", flag: "🇵🇭", placeholder: "0917 123 4567" },
  { code: "PL", name: "Poland", dialCode: "+48", flag: "🇵🇱", placeholder: "512 345 678" },
  { code: "PT", name: "Portugal", dialCode: "+351", flag: "🇵🇹", placeholder: "912 345 678" },
  { code: "QA", name: "Qatar", dialCode: "+974", flag: "🇶🇦", placeholder: "3312 3456" },
  { code: "RW", name: "Rwanda", dialCode: "+250", flag: "🇷🇼", placeholder: "078 123 4567" },
  { code: "SA", name: "Saudi Arabia", dialCode: "+966", flag: "🇸🇦", placeholder: "050 123 4567" },
  { code: "SN", name: "Senegal", dialCode: "+221", flag: "🇸🇳", placeholder: "77 123 45 67" },
  { code: "SL", name: "Sierra Leone", dialCode: "+232", flag: "🇸🇱", placeholder: "076 123456" },
  { code: "SG", name: "Singapore", dialCode: "+65", flag: "🇸🇬", placeholder: "8123 4567" },
  { code: "ES", name: "Spain", dialCode: "+34", flag: "🇪🇸", placeholder: "612 34 56 78" },
  { code: "SE", name: "Sweden", dialCode: "+46", flag: "🇸🇪", placeholder: "070 123 45 67" },
  { code: "CH", name: "Switzerland", dialCode: "+41", flag: "🇨🇭", placeholder: "079 123 45 67" },
  { code: "TZ", name: "Tanzania", dialCode: "+255", flag: "🇹🇿", placeholder: "0712 345 678" },
  { code: "TG", name: "Togo", dialCode: "+228", flag: "🇹🇬", placeholder: "90 12 34 56" },
  { code: "TT", name: "Trinidad & Tobago", dialCode: "+1868", flag: "🇹🇹", placeholder: "(868) 123-4567" },
  { code: "TR", name: "Turkey", dialCode: "+90", flag: "🇹🇷", placeholder: "0532 123 45 67" },
  { code: "UG", name: "Uganda", dialCode: "+256", flag: "🇺🇬", placeholder: "0712 345678" },
  { code: "VN", name: "Vietnam", dialCode: "+84", flag: "🇻🇳", placeholder: "091 234 56 78" },
  { code: "ZM", name: "Zambia", dialCode: "+260", flag: "🇿🇲", placeholder: "097 1234567" },
  { code: "ZW", name: "Zimbabwe", dialCode: "+263", flag: "🇿🇼", placeholder: "077 123 4567" },
];

export function getCountryByDialOrCode(val: string): CountryDialInfo | undefined {
  if (!val) return undefined;
  const upper = val.toUpperCase().trim();
  return ALL_COUNTRY_DIAL_CODES.find(
    (c) => c.code === upper || c.dialCode === val || c.name.toLowerCase() === val.toLowerCase()
  );
}
