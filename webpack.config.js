const path = require("path");
const webpack = require("webpack");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const { CleanWebpackPlugin } = require("clean-webpack-plugin");
const CopyPlugin = require("copy-webpack-plugin");

const config = {
    entry: {
        main: "./src/index.ts"
    },
    optimization: {
        splitChunks: {
            cacheGroups: {
                phaser: {
                    test: /[\\/]node_modules[\\/]phaser[\\/]/,
                    name: "phaser",
                    chunks: "all",
                },
                phasereditor2d: {
                    test: /[\\/]node_modules[\\/]@phasereditor2d[\\/]/,
                    name: "phasereditor2d",
                    chunks: "all",
                }
            }
        }
    },
    output: {
        path: path.resolve(__dirname, "dist"),
        filename: "[name]-[contenthash].bundle.js",
        assetModuleFilename: "asset-packs/[name]-[hash][ext][query]",
    },
    module: {
        rules: [
            {
                test: /\.tsx?$/,
                use: "ts-loader",
                exclude: /node_modules/,
            },
            {
                test: /\.json/,
                type: "asset/resource",
                exclude: /node_modules/,
            }
        ],
    },
    resolve: {
        extensions: [".tsx", ".ts", ".js"],
    },
    devServer: {
        historyApiFallback: true,
        allowedHosts: 'all',
        static: {
            directory: path.resolve(__dirname, "./dist"),
        },
        open: true,
        hot: true,
        port: 8080,
    },
    plugins: [
        new HtmlWebpackPlugin({
            template: path.join(__dirname, "src/index.html"),
            minify: false
        }),
        new CleanWebpackPlugin(),
        new CopyPlugin({
            patterns: [
                {
                    from: "static",
                    globOptions: {
                        // asset pack files are imported in code as modules
                        // + archivos que el juego no usa (no se publican: Poki pide un build limpio y liviano)
                        ignore: ["**/publicroot", "**/*-pack.json", "**/audio/FinalLaser.wav", "**/audio/Neon Pursuit2.mp3", "**/assets/base.png", "**/assets/guapen.png"]
                    }
                }
            ]
        }),
    ]
};

// recarga en caliente solo al desarrollar
module.exports = (env, argv) => {
    if (argv.mode !== "production") config.plugins.push(new webpack.HotModuleReplacementPlugin());
    return config;
};
