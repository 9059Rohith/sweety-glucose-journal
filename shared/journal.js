export const slots = {
  fasting: "Morning (fasting)",
  breakfast: "After breakfast",
  lunch: "After lunch",
  dinner: "After dinner",
};

export const periods = {
  daily: "Daily",
  mtd: "Month to date",
  monthly: "Previous month",
};

export function validDate(day) {
  if (
    typeof day !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    day < "0001-01-01"
  )
    return false;
  const parsed = new Date(day + "T12:00:00Z");
  return (
    Number.isFinite(parsed.valueOf()) &&
    parsed.toISOString().slice(0, 10) === day
  );
}

export function readingError({ day, slot, value }, today) {
  if (!validDate(day)) return "Choose a valid date.";
  if (day > today) return "Date cannot be in the future.";
  if (!Object.hasOwn(slots, slot)) return "Choose one of the four time slots.";
  if (value === "" || value == null) return "Please enter a glucose value.";
  if (!Number.isInteger(value) || value < 40 || value > 600)
    return "Value must be a whole number between 40 and 600 mg/dl.";
  return "";
}
