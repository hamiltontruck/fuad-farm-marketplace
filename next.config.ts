import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const unavailableWorkerBindings = fileURLToPath(
  new URL("./build/non-worker-bindings.ts", import.meta.url),
);

const nextConfig: NextConfig = {
  webpack(config, { webpack }) {
    config.plugins.push(
      new webpack.NormalModuleReplacementPlugin(
        /^cloudflare:workers$/,
        unavailableWorkerBindings,
      ),
    );
    return config;
  },
};

export default nextConfig;
