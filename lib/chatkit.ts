// Used by the chat in the browser too, so nothing here may touch the database.
export const REACTIONS = ["👍", "❤️", "😂", "🎉", "😮", "🙏"];
export const EMOJI = ["😀", "😂", "😅", "😍", "😎", "🤔", "😴", "😭", "😱", "🥳", "👍", "👏", "🙏", "💪", "👋", "🔥", "✨", "🎉", "❤️", "✅", "📚", "📝", "💡", "⏰"];
export const MAX_CHOICES = 6;
export const MAX_PINS = 5;

/** A message of just a few emoji is shown large. */
export const isBigEmoji = (s: string) => s.length <= 24 && /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f|\s)+$/u.test(s);
