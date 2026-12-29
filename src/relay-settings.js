// Relay server for network races.
//
// When two computers cannot reach each other directly, the race goes through this relay.
// Copy the three values from your relay account (for example the TURN credentials page at metered.ca)
// and paste each one between its quote marks. Leave them empty to play without a relay.
//
// Anyone who can see the game's files can see these values.

export const RELAY = {
  address: 'global.relay.metered.ca',
  username: 'ae390c9701051b63353bc670',
  password: 'FHsN5xVLEnHIS6h9', // Metered calls this the credential
};
