// `DATABASE_URL=… pnpm --filter @folioviv/db repair:shop-owners [--apply]` — the shops whose `owner_id` names no owner of theirs
// (krizaka-internal#8265). Without `--apply` it only counts and lists them. With it, each shop that still has an owner member is handed over, one
// transaction and one audit line per shop; running it again changes nothing. A shop with no owner at all is only ever listed. Prints ids, never a name.
import { pg, poolConfig } from "./client";
import { handOverShops, misownedShops } from "./shop-owners";
import { transactionOn } from "./transaction";

const pool = new pg.Pool(poolConfig(process.env.DATABASE_URL ?? "", process.env.DATABASE_CA_CERT, 1));
try {
  const { strayed, ownerless } = await transactionOn(pool, misownedShops);
  console.log(`to hand over: ${strayed.length}; without any owner: ${ownerless.length}`);
  for (const id of strayed) console.log(`to hand over: ${id}`);
  for (const id of ownerless) console.log(`no owner: ${id}`);
  for (const id of process.argv.includes("--apply") ? strayed : []) {
    const moved = await transactionOn(pool, (run) =>
      handOverShops(run, [id], { actorId: null, actorLabel: "repair-shop-owners" }),
    );
    console.log(`${moved.length ? "handed over" : "already right"}: ${id}`);
  }
} finally {
  await pool.end();
}
