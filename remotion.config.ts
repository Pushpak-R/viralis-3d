import { Config } from "@remotion/cli/config";

// CPU-only runners: three.js draws through SwiftShader via ANGLE
Config.setChromiumOpenGlRenderer("swangle");
Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(92);
