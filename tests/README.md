# Backend contract tests

Run the fast application contracts with:

```powershell
npm run test:contracts
```

Run the transactional and RLS contracts against the local Supabase stack with:

```powershell
npx supabase start
npm run test:db
```

The database suite runs inside a transaction and rolls back all fixtures. It must never be pointed at production.
