# Send to na'at from an iPhone Shortcut

The Shortcut saves a file in `naat-cloud`, then edits the "na'at bell" issue, just as the app does. Replace `YOU` with your GitHub name and `1` with the number of your "na'at bell" issue.

Start with whatever collects the text (Ask for Input, Dictate Text, the Share Sheet) and put it in a variable called **Note**. Then:

```text
1  Format Date [Current Date]
      Date Format: Custom   Format String: yyyy-MM-dd-HHmmssZ
2  Text  [Note]                     plain text, even when a rich note is shared
3  Encode [Text] with base64        Line Breaks: None
4  Get Contents of URL  https://api.github.com/repos/YOU/naat-cloud/contents/chat/phone/[Formatted Date].md
      Method: PUT
      Headers: Authorization  Bearer YOUR_KEY
      Request Body: JSON
        message  (Text)  capture
        content  (Text)  [Base64 Encoded]
5  Get Value for [message] in [Contents of URL]      empty when all went well
6  Get Contents of URL  https://api.github.com/repos/YOU/naat-cloud/issues/1
      Method: PATCH
      Headers: Authorization  Bearer YOUR_KEY
      Request Body: JSON
        body  (Text)  [Formatted Date]
7  Show Notification  "Sent to na'at [Dictionary Value]"
```

The capital `Z` in step 1 matters: it adds the offset from UTC, so captures sort correctly when you travel.

If the notification ends with words such as "Bad credentials" or "Not Found", the capture was not saved: check the key and the address.

The key is a fine-grained one that opens only `naat-cloud` (Contents and Issues: read and write). It sits inside the Shortcut, so don't share the Shortcut.
