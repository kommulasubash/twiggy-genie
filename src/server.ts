import "./mcp.ts";
import { app, errors } from "./app.ts";
import { simulate } from "./service.ts";
app.use(errors);
simulate();
app.listen(Number(process.env.PORT ?? 4000));
