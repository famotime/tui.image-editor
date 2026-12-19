/* eslint-disable */
module.exports = () => ({
  mode: 'development',
  devServer: {
    compress: true,
    open: {
      target: ['http://localhost:8080'],
    },
    hot: true,
    host: '0.0.0.0',
    static: './examples',
    allowedHosts: 'all',
  },
  devtool: 'eval-source-map',
});
