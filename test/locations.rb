require 'yaml'
require 'liquid'
require 'minitest/autorun'

class LocationTest < Minitest::Test
  def setup
    settings = YAML.safe_load(File.read(File.expand_path('../src/settings.yml', __dir__)))
    @fields = settings.fetch('custom_fields')
    @locations = @fields.select { |field| field['field_type'] == 'lat_lon' }
    @polling = Liquid::Template.parse(settings.fetch('polling_url'), error_mode: :strict)
  end

  def test_optional_time_zone_picker_passes_blank_or_selected_zone
    field = @fields.find { |item| item['keyname'] == 'zone_override' }
    assert_equal 'time_zone', field.fetch('field_type')
    assert_equal true, field.fetch('optional')
    assert_nil field['default']
    shared = File.read(File.expand_path('../src/shared.liquid', __dir__))
    template = Liquid::Template.parse(shared + '{{ options }}', error_mode: :strict)
    [{}, {'zone_override' => ''}, {'zone_override' => 'Asia/Singapore'}].each do |values|
      html = template.render!('trmnl' => {'plugin_settings' => {'custom_fields_values' => values}})
      assert_includes html, %(data-zone="#{values['zone_override']}")
    end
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

class UnitsImportTest < Minitest::Test
  def test_units_and_thresholds_reach_the_layout
    fields = YAML.safe_load(File.read(File.expand_path('../src/settings.yml', __dir__))).fetch('custom_fields')
    units = fields.find { |f| f['keyname'] == 'units' }
    assert_equal 'metric', units.fetch('default')
    assert_equal %w[metric imperial uk], units.fetch('options').flat_map(&:values)
    optional = fields.select { |f| f['optional'] }.map { |f| f['keyname'] }
    units.fetch('conditional_validation').each do |rule|
      assert_empty (rule.fetch('visible') + rule.fetch('hidden')) - optional
    end
    shared = File.read(File.expand_path('../src/shared.liquid', __dir__))
    template = Liquid::Template.parse(shared + '{{ options }}', error_mode: :strict)
    values = {'units'=>'imperial','min_f'=>'32','max_f'=>'89.6','rain_in'=>'0','wind_mph'=>'20'}
    html = template.render!('trmnl'=>{'plugin_settings'=>{'custom_fields_values'=>values}})
    values.each { |key,value| assert_includes html, %(data-#{key.tr('_','-')}="#{value}") }
  end
end
