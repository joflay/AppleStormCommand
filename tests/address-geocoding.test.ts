import assert from "node:assert/strict";
import test from "node:test";

import {
  exactAddressComponentsMatch,
  parseStreetAddress,
  type ExactAddressQuery,
} from "@/lib/intake/address-geocoding";

const query: ExactAddressQuery = {
  streetAddress: "11200 Broadway Street",
  city: "Pearland",
  state: "TX",
  zipCode: "77584",
};

const returnedAddress = {
  house_number: "11200",
  road: "West Broadway Street",
  town: "Pearland",
  state: "Texas",
  "ISO3166-2-lvl4": "US-TX",
  postcode: "77584",
  country_code: "us",
};

test("street parser keeps the exact primary address and removes a unit", () => {
  assert.deepEqual(
    parseStreetAddress("2336 Redwood Ridge Trail, Suite 200"),
    {
      houseNumber: "2336",
      road: "Redwood Ridge Trail",
    },
  );
  assert.equal(parseStreetAddress("Broadway Street"), null);
  assert.equal(parseStreetAddress("PO Box 100"), null);
});

test("exact address matching accepts normalized suffixes and a provider-added direction", () => {
  const parsed = parseStreetAddress(query.streetAddress);
  assert.ok(parsed);
  assert.equal(
    exactAddressComponentsMatch(query, parsed, returnedAddress),
    true,
  );

  const abbreviated = parseStreetAddress("11200 Broadway St");
  assert.ok(abbreviated);
  assert.equal(
    exactAddressComponentsMatch(query, abbreviated, returnedAddress),
    true,
  );
});

test("exact address matching rejects changed house numbers, ZIP codes, and explicit directions", () => {
  const parsed = parseStreetAddress(query.streetAddress);
  assert.ok(parsed);

  assert.equal(
    exactAddressComponentsMatch(query, parsed, {
      ...returnedAddress,
      house_number: "11202",
    }),
    false,
  );
  assert.equal(
    exactAddressComponentsMatch(query, parsed, {
      ...returnedAddress,
      postcode: "77581",
    }),
    false,
  );

  const explicitlyEast = parseStreetAddress("11200 East Broadway Street");
  assert.ok(explicitlyEast);
  assert.equal(
    exactAddressComponentsMatch(query, explicitlyEast, returnedAddress),
    false,
  );
});
