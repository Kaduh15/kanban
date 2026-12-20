ALTER TABLE tasks
  ADD COLUMN description text CHECK (char_length(description) <= 500),
  ADD COLUMN priority text CHECK (priority IN ('low', 'medium', 'high')),
  ADD COLUMN label text CHECK (char_length(label) <= 30);
