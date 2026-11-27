import { httpRouter } from "convex/server";
import { squareWebhook } from "./square";

const http = httpRouter();

http.route({
  path: "/square/webhook",
  method: "POST",
}, squareWebhook);

export default http;
