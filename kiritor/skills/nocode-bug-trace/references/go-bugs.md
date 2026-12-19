# Go bug catalogue

One section per Go pattern id from `scripts/patterns.mjs`. Each says **how to confirm** the cause from code and git only (no app run, no production access) and **the usual fix**. Go support is the light level: traces, patterns, blame and history work like Kotlin and Next; "same code path" is a `git grep` by function name, not a type-checked call graph.

Reading Go traces:
- `panic: <message>` is the error. With `[recovered]` and a second `panic:`, the **first** one is the original.
- After `goroutine N [running]:` frames come in pairs: the function line (`pkg.(*Type).Method(args)`) then the file line (`/abs/path/file.go:42 +0x1d`). The first pair of ours under the panicking goroutine is where to start; `runtime.gopanic`, `runtime.panicmem` and frames in `GOROOT` or `/pkg/mod/` are framework.
- `.func1`, `.func2` are closures inside the named function; `created by X in goroutine N` shows who started the goroutine.
- Only the panicking goroutine matters for a panic; for `all goroutines are asleep` and `DATA RACE` read **every** goroutine listed.
- `go test` failures print `file_test.go:20: message`: the test line, not the code line. Read the test, then the code it calls.
- Wrapped errors read outside-in: `cancel order 42: get order: sql: no rows in result set` → the last part is the root, each prefix is a `fmt.Errorf("...: %w")` you can `git grep`.

## go-nil
Confirm: on the failing line, which pointer, interface, map value or method receiver is nil. Look one step back: a `(*T, error)` call whose error was ignored or logged and continued, a constructor that leaves a field nil, a struct decoded from JSON with a missing object.
Fix: check the error and return; initialise in the constructor; return a typed error instead of `nil, nil`.

## go-nil-map
Confirm: `var m map[K]V` or a struct field map that no `make` or constructor initialises before the write.
Fix: `make` in the constructor; lazily `if m == nil { m = make(...) }` for zero-value-friendly types.

## go-index
Confirm: index or slice expression on the failing line; what makes the slice shorter (empty result, `strings.Split` on missing separator, user input).
Fix: length check with a clear error; `strings.Cut` instead of `Split(...)[1]`.

## go-type-assert
Confirm: `x.(T)` without `ok`; values from `interface{}`/`any` (JSON gives `float64` for numbers, `map[string]any` for objects), context values set elsewhere with another type.
Fix: `v, ok := x.(T)`; typed structs instead of `any`; typed context keys.

## go-deadlock
Confirm: read every goroutine in the dump: `chan send`, `chan receive`, `sync.WaitGroup.Wait`, `sync.Mutex.Lock`. Pair each blocked operation with the side that should unblock it.
Fix: close channels from the sender when done; `defer wg.Done()` right after `wg.Add`; buffered channels only with a reason; consistent lock order; `select` with `ctx.Done()`.

## go-concurrent-map
Confirm: the map is reachable from more than one goroutine (package variable, handler struct field, cache) without a mutex.
Fix: `sync.RWMutex` around access or `sync.Map`; suggest `go test -race ./...` as a command.

## go-race
Confirm: the race report shows two stacks (write and previous read/write); find the shared variable in both.
Fix: lock, channel, or `atomic`; copy the loop variable before Go 1.22; don't copy structs that contain a mutex.

## go-closed-chan
Confirm: every `close(ch)` call site (`git grep -n "close(<name>)"`); senders still running after shutdown.
Fix: one owner closes once (`sync.Once`); stop senders with a context before closing.

## go-ctx
Confirm: which call returned the error (frame or wrapped message); the timeout on that context and where it was created; background goroutines using `r.Context()` after the handler returned.
Fix: per-call timeouts; `context.WithoutCancel(ctx)` (Go 1.21+) or a fresh context for background work; find the slow query or call instead of raising the timeout.

## go-no-rows
Confirm: `QueryRow().Scan` / ORM `First` with no match; the filter (id, tenant, soft delete); whether "not found" is expected.
Fix: `errors.Is(err, sql.ErrNoRows)` → 404 / empty result; correct the filter.

## go-sql
Confirm: constraint name or SQLSTATE in the message → migration (`git grep -n <name>`); after a schema change, `SELECT` columns vs `Scan(&a, &b, ...)` order and count.
Fix: idempotent inserts / upsert; align Scan with SELECT (or use named struct scanning); add the migration.

## go-json
Confirm: struct field types and `json:"..."` tags vs the payload pasted; the response status and content type before `Decode`.
Fix: correct types or tags; `json.Number` / custom `UnmarshalJSON`; check `resp.StatusCode` first.

## go-conn
Confirm: host/port config key names (never values); `resp.Body.Close()` missing (connections never reused); client without timeout; keep-alive closed by a proxy (`EOF`, `connection reset`).
Fix: close bodies; one shared `http.Client` with timeouts; retries only for idempotent calls.

## go-fd
Confirm: every `os.Open`, `http.Get`, `db.Query` has a matching `defer x.Close()` (and `rows.Close()`); `http.Client` created per request.
Fix: close on every path; reuse clients and DB pools.

## go-oom
Confirm: `io.ReadAll` on bodies or files of unbounded size; goroutines started per item without a limit; recursion without exit (`goroutine stack exceeds`).
Fix: stream (`json.NewDecoder`, `io.Copy`); worker pools / semaphores; `http.MaxBytesReader`.

## go-build
Confirm: the identifier or signature in the message; `git log -S<identifier>` finds the rename; import cycles come from the newest import between the two packages.
Fix: update callers; move shared types to a lower package; `go mod tidy` as a command for the user.
