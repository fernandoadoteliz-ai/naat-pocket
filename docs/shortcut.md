# Send to na'at from an iPhone Shortcut

Two Shortcuts, so that a note written without internet is never lost. The first saves the note as a file in `iCloud Drive/Shortcuts/naat-outbox`. The second sends every file in that folder, and deletes each one only once GitHub has it. Replace `YOU` with your GitHub name. Make the `naat-outbox` folder in the Files app first.

**na'at send**

```text
1  Get Contents of Folder  naat-outbox
2  If [Folder Contents] [has any value]
3    Repeat with Each [Folder Contents]
4      Match Text  \d{4}-\d{2}-\d{2}-\d{6}.\d{4}  in [Repeat Item: Name]
5      Encode [Repeat Item] with base64     Line Breaks: None
6      Get Contents of URL  https://api.github.com/repos/YOU/naat-cloud/contents/chat/phone/[Matches].md
          Method: PUT
          Headers: Authorization  Bearer YOUR_KEY
          Request Body: JSON
            message  (Text)  capture
            content  (Text)  [Base64 Encoded]
7      Text  [Contents of URL]
8      If [Text] [contains] sha             saved now, or by an earlier try
9        Delete Files [Repeat Item]
10     Otherwise
11       Show Notification  "Still waiting: [Text]"
12     End If
13   End Repeat
14   Show Notification  "Sent to na'at"
15 End If
```

**na'at** starts with whatever collects the text (Ask for Input, Dictate Text, the Share Sheet) and puts it in a variable called **Note**. Then:

```text
1  Format Date [Current Date]     Custom: yyyy-MM-dd-HHmmssZ
2  Text  [Note]                   plain text, even when a rich note is shared
3  Save File [Text]               Ask Where to Save: Off
      Folder: naat-outbox         Subpath: [Formatted Date].txt
4  Run Shortcut  na'at send
```

## Save a whole page

Some sites, LinkedIn and Instagram among them, refuse automated readers, so na'at can't open those links. This third Shortcut, **na'at page**, sends the text of the page you have open in Safari. Select a part first to send only that. In its details, turn on **Show in Share Sheet** and accept only **Safari web pages**. In the iPhone's Shortcuts settings, under Advanced, turn on **Allow Running Scripts**.

```text
1  Run JavaScript on Web Page  [Shortcut Input]     the script below
2  Ask for Input  "Why this one?"                   optional
3  Text  [Provided Input], an empty line, [JavaScript Result]
4  Set Variable  Note  to [Text]
5  the four steps of na'at, from Format Date on
```

```js
const picked = String(getSelection()).trim();
const page = (document.querySelector("main") || document.body).innerText;
const text = (picked || page).replace(/\n\s*\n+/g, "\n\n").trim().slice(0, 20000);
completion([location.href, document.title, "", text].join("\n"));
```

Open a job in Safari, not in the LinkedIn app, and tap "Show more" first. Without the Shortcut, copy the text and paste it into na'at pocket as a note.

na'at sorts the notes once a day, at the evening run. To sort sooner, tap "sort now" in na'at pocket. A daily automation that runs **na'at send** a little before the evening check-in sends what is still waiting.

The capital `Z` in the date format matters: it adds the offset from UTC, so captures sort correctly when you travel.

"Bad credentials" means a wrong key. "Not Found" means a wrong address, or a key that does not open `naat-cloud`.

The key is a fine-grained one that opens only `naat-cloud` (Contents: read and write). It sits inside the Shortcut, so don't share the Shortcut.
