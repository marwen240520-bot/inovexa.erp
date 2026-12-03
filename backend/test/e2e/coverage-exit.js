// Mesure de couverture des tests de bout en bout (voir coverage.sh) : chargé avant l'API avec NODE_OPTIONS=--require.
// Sur SIGTERM (fin d'une suite), sortie immédiate et NORMALE : V8 n'écrit sa couverture que sur une sortie normale.
process.on('SIGTERM', () => process.exit(0));
process.on('SIGINT', () => process.exit(0));
