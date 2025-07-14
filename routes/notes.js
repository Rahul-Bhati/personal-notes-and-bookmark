const express = require('express');
const Note = require('../models/Note');

const router = express.Router();

// GET /api/notes - Get all notes with optional search and filtering
router.get('/', async (req, res) => {
  try {
    const { q, tags, favorite } = req.query;
    const query = { user: req.user._id };

    // Text search
    if (q) {
      query.$text = { $search: q };
    }

    // Tag filtering
    if (tags) {
      const tagArray = tags.split(',').map(tag => tag.trim().toLowerCase());
      query.tags = { $in: tagArray };
    }

    // Favorite filtering
    if (favorite === 'true') {
      query.isFavorite = true;
    }

    const notes = await Note.find(query)
      .sort({ updatedAt: -1 })
      .select('-user');

    res.json(notes);
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/notes - Create a new note
router.post('/', async (req, res) => {
  try {
    const { title, content, tags, isFavorite } = req.body;

    // Validation
    if (!title || !content) return res.status(400).json({ error: 'Title and content are required' });

    if (title.length > 200) return res.status(400).json({ error: 'Title must be less than 200 characters' });

    if (content.length > 10000) return res.status(400).json({ error: 'Content must be less than 10000 characters' });

    // Process tags
    const processedTags = tags ? tags.map(tag => tag.trim().toLowerCase()).filter(tag => tag) : [];

    const note = new Note({
      title,
      content,
      tags: processedTags,
      isFavorite: isFavorite || false,
      user: req.user._id
    });

    await note.save();

    const noteResponse = note.toObject();
    delete noteResponse.user;

    res.status(201).json(noteResponse);
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/notes/:id - Get a specific note
router.get('/:id', async (req, res) => {
  try {
    const note = await Note.findOne({ 
      _id: req.params.id, 
      user: req.user._id 
    }).select('-user');

    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    res.json(note);
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid note ID' });
    }
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/notes/:id - Update a note
router.put('/:id', async (req, res) => {
  try {
    const { title, content, tags, isFavorite } = req.body;

    // Validation
    if (!title || !content) {
      return res.status(400).json({ error: 'Title and content are required' });
    }

    if (title.length > 200) {
      return res.status(400).json({ error: 'Title must be less than 200 characters' });
    }

    if (content.length > 10000) {
      return res.status(400).json({ error: 'Content must be less than 10000 characters' });
    }

    // Process tags
    const processedTags = tags ? tags.map(tag => tag.trim().toLowerCase()).filter(tag => tag) : [];

    const note = await Note.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      {
        title,
        content,
        tags: processedTags,
        isFavorite: isFavorite || false
      },
      { new: true, runValidators: true }
    ).select('-user');

    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    res.json(note);
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid note ID' });
    }
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/notes/:id - Delete a note
router.delete('/:id', async (req, res) => {
  try {
    const note = await Note.findOneAndDelete({ 
      _id: req.params.id, 
      user: req.user._id 
    });

    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }

    res.json({ message: 'Note deleted successfully' });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(400).json({ error: 'Invalid note ID' });
    }
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;