# Study workspace rollout

Keep the prior production deployment available until staging passes. Apply the two additive migrations in order before serving the new code.

1. Apply `20261214092313_reader_documents.sql` after the existing catalog and queue migrations. It creates a private Supabase Storage bucket and server-only document and mark tables.
2. Apply `20261214093350_study_answers.sql` for passage retrieval. Confirm the server role has access and ordinary client roles cannot execute either RPC.
3. Build with `npm run build` so the pinned PDF reader and worker are copied to public assets. Check both files load with the deployed content security policy.
4. On staging, test two student accounts and one allowlisted admin. Confirm private PDFs, manual completion, ink and Ask AI results remain separate. Review the bucket retention policy for abandoned uploads and deleted accounts before rollout. Signed read URLs expire after three minutes.
5. Try an S Pen on an actual tablet, including scrolling, handwriting, undo, switching pages, reload and a second device. Wait for Saved before navigating away. PDF exports with no text layer can be annotated but need OCR before text retrieval.
6. Verify the configured provider can select quotes. An unavailable provider should return search matches only. Test representative questions against the verified source pages. Measure search latency on a representative catalog before expanding access.

## Adding official content

Upload the deck first. In Notes, upload modules or Samsung Notes PDF exports. In Library, choose Past paper, MTP or RTP. Only enable publication for material cleared for all signed-in students. PDF uploads default to private. The reader supports new uploads up to 50 MB, subject to project limits. Existing material records are retained separately.

Enter a complete question map at paper upload. Each line contains a unique question label, one-based PDF page and vertical offset as a percentage from the top, followed by zero or more official card keys. Use a vertical bar to separate fields.

```text
Q1(a) | 2 | 15 | FR-01-001 | FR-01-002
Q1(b) | 2 | 65
```

Every row counts in the denominator. An unlinked question stays unsolved through cards. Each linked card must have at least one Good or Easy rating on its current content version. Marking a paper done is independent of the question count. Missing rows mean the index is incomplete. Validate every link against the actual PDF before publication.
