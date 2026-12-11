require 'yaml'
require 'liquid'
require 'minitest/autorun'

class LocationTest < Minitest::Test
  def setup
    settings = YAML.safe_load(File.read(File.expand_path('../src/settings.yml', __dir__)))
    @locations = settings.fetch('custom_fields').select { |field| field['field_type'] == 'lat_lon' }
    @polling = Liquid::Template.parse(settings.fetch('polling_url'), error_mode: :strict)
  end

  def urls(fields)
    @polling.render!(fields, strict_variables: true, strict_filters: true).lines.map(&:strip)
  end

  def test_defaults_and_local_preview_poll_home_then_work
    assert_equal %w[home_location work_location], @locations.map { |field| field.fetch('keyname') }
    defaults = @locations.to_h { |field| [field.fetch('keyname'), field.fetch('default')] }
    expected = [
      'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=47.3769&lon=8.5417',
      'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=47.395&lon=8.512'
    ]
    assert_equal expected, urls(defaults)
    preview = YAML.safe_load(File.read(File.expand_path('../.trmnlp.yml', __dir__)))
    assert_equal expected, urls(preview.fetch('custom_fields'))
  end

  def test_signed_coordinates_and_picker_precision
    assert_equal [
      'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=-33.8688&lon=151.2093',
      'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=51.5074&lon=-0.1278'
    ], urls('home_location' => '-33.86882, 151.209296', 'work_location' => '51.50741,-0.12779')
  end
end
