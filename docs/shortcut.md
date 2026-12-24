# Send to na'at from an iPhone Shortcut

Two Shortcuts, so that a note written without internet is never lost. The first saves the note as a file in `iCloud Drive/Shortcuts/naat-outbox`. The second sends every file in that folder, and deletes each one only once GitHub has it. Replace `YOU` with your GitHub name and `1` with the number of your "na'at bell" issue. Make the `naat-outbox` folder in the Files app first.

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
14   Get Contents of URL  https://api.github.com/repos/YOU/naat-cloud/issues/1
        Method: PATCH
        Headers: Authorization  Bearer YOUR_KEY
        Request Body: JSON
          body  (Text)  [Current Date]
15   Show Notification  "Sent to na'at"
16 End If
```

**na'at** starts with whatever collects the text (Ask for Input, Dictate Text, the Share Sheet) and puts it in a variable called **Note**. Then:

```text
1  Format Date [Current Date]     Custom: yyyy-MM-dd-HHmmssZ
2  Text  [Note]                   plain text, even when a rich note is shared
3  Save File [Text]               Ask Where to Save: Off
      Folder: naat-outbox         Subpath: [Formatted Date].txt
4  Run Shortcut  na'at send
```

A daily automation that runs **na'at send** a little before the evening check-in sends what is still waiting.

The capital `Z` in the date format matters: it adds the offset from UTC, so captures sort correctly when you travel.

"Bad credentials" means a wrong key. "Not Found" means a wrong address, or a key that does not open `naat-cloud`.

The key is a fine-grained one that opens only `naat-cloud` (Contents and Issues: read and write). It sits inside the Shortcut, so don't share the Shortcut.
