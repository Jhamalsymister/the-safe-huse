# Copyright (C) 2026 Jhamal Symister
# Licensed under the GNU General Public License v2.0.

defmodule GeoSatPhotoTest do
  use ExUnit.Case
  test "star urls" do
    assert GeoSatPhoto.star_url("goes19", "fulldisk", "geocolor") =~ "GOES19/ABI/FD/GEOCOLOR/latest.jpg"
    assert GeoSatPhoto.star_url("goes18", "conus", "geocolor") =~ "GOES18/ABI/CONUS"
  end
  test "bad sat raises", do: assert_raise(ArgumentError, fn -> GeoSatPhoto.sat_code("nope") end)
end
