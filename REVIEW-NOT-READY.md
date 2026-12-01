# Review branch: patch only

The scanner and best-first signal layout are provided as an encoded split patch under review/. The application files are unchanged from main. This is not ready for trading, merging or deployment; safety fixes, integration and testing remain outstanding. The drawer is not included.

To reconstruct for review: concatenate the numbered scanner-patch parts in order, base64-decode, then gunzip. Apply only to the documented baseline after review.
