/** Deterministic, local guidance. Never claims that a model ran or that data was read. */
export function atlasQuickReply(input:string):string {
 const text=input.toLowerCase().trim();
 if(/^(hi|hey|hello|yo|bro)[!. ]*$/.test(text))return "Hey! What are we up to? Planning a getaway, adding an old trip, or sorting out Atlas?";
 if(/past trip|memories|publish|journal|photos|trip story/.test(text))return "Open Trips → Add a past trip. Pick your photos, group them by place, and use the trip interview to draft your story. Review everything before publishing.";
 if(/plan|destination|itinerary|travel|trip/.test(text))return "Start with Trips → Save a destination. You can add dates when they're fixed. For destination recommendations, open Destination guide in my settings. For a personalised answer here, use Private AI and approve the message.";
 if(/money|spend|budget|finance|expense/.test(text))return "Your actual spending lives in Atlas Finance, not this chat. Open Ask My Money for an on-device recap of reviewed transactions. I won't guess your balances or send your records elsewhere.";
 if(/music|song|playlist/.test(text))return "Open Music from Trips to browse your library. Your music controls and optional assistant permissions are in Settings.";
 if(/backup|restore|cloud|account/.test(text))return "Open Settings → Atlas account for app-data backup and restore. Trip photo uploads are separate under Cloud storage. I won't change or delete anything without your approval.";
 return "I can guide you around Atlas offline, but I don't have a language model ready for that question. Use Private AI to send just your approved message, or enable an optional on-device model in Settings.";
}
